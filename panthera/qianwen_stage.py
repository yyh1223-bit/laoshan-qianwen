"""Panthera-HT desktop extension. All motor I/O runs on RobotWorker."""
import json
import math
import secrets
import threading
import time
from pathlib import Path

from PyQt5 import QtCore, QtNetwork, QtWidgets, QtWebSockets

POSE_ID = '43770c06cb9b4e7b9b8a6b1116df9fc7'
KEYFILE = Path(__file__).resolve().parents[1] / 'stage-link.json'
URL = 'ws://127.0.0.1:8796/ws/panthera'
PERIOD, CYCLES = .5, 3
HOLD_SECONDS, HOLD_TIMEOUT = 5.0, 17.0


def fresh_states(robot, check):
    """Wait for all channels, repeating only the read request on a partial reply."""
    motors = robot.Motors
    def stamps():
        return [float(m.get_current_motor_state().time) for m in motors]
    before = stamps()
    start = retry = time.monotonic()
    while True:
        check()
        now = time.monotonic()
        if now >= retry:
            robot.send_get_motor_state_cmd()
            retry = now + .018
        time.sleep(.005)
        check()
        after = stamps()
        missing = [i+1 for i,(a,b) in enumerate(zip(before,after)) if not b>a]
        if not missing:
            break
        if time.monotonic()-start >= .12:
            raise RuntimeError(f'反馈未更新，电机 {missing}，时间戳 {after}')
    states = [m.get_current_motor_state() for m in motors]
    if len(states)<6 or any(s.fault or s.ID!=i+1 or not all(map(math.isfinite,
            (s.position, s.velocity, s.torque))) for i,s in enumerate(states)):
        raise RuntimeError('电机故障或读数无效')
    return states


class Probe:
    """Run only in the existing serial worker, before any stage command."""
    def run(self, worker):
        begin = time.monotonic()
        worst = 0
        try:
            for _ in range(24):
                if not worker._alive or not worker._queue.empty():
                    return
                start = time.monotonic()
                states = fresh_states(worker.robot,lambda: None)
                worst = max(worst,time.monotonic()-start)
                if time.monotonic()-begin>.4:
                    break
            worker.log(f'反馈检测：{len(states)} 台电机，{_+1} 轮通过，最长 {1000*worst:.1f} ms')
        except Exception as exc:
            worker.log('反馈检测失败：'+str(exc))


class Move:
    def __init__(self, number, action, target, amplitude, speed, torque):
        self.number, self.action = number, action
        self.target, self.amp = list(target), math.radians(amplitude)
        self.speed, self.torque = speed, torque
        self.cancel = threading.Event()
        self.started = False
        self.beat = self.created = time.monotonic()

    def check(self):
        if self.cancel.is_set():
            raise InterruptedError('联动已取消')
        if time.monotonic()-self.beat > 1.15:
            raise RuntimeError('联动心跳超时')

    def run(self, worker):
        r = worker.robot
        if (r is None or r.motor_count != 6 or worker._stream is not None
                or worker._pending_wait is not None or worker._hold_target is None
                or time.monotonic()-self.created > .5):
            raise RuntimeError('机械臂未连接、忙碌或未保持位置')
        last_ui = 0
        def feedback():
            nonlocal last_ui
            states = fresh_states(r,self.check)[:6]
            pos = [float(v.position) for v in states]
            if worker._out_of_range(pos):
                raise RuntimeError('读数超限')
            if time.monotonic()-last_ui>.10:
                worker._poll_finish()
                last_ui = time.monotonic()
            if worker._stall_warned or worker._fault_warned:
                raise RuntimeError('检测到堵转或故障')
            return pos,max(abs(v.velocity) for v in states)

        def error(a,b):
            return max(abs(x-y) for x,y in zip(a,b))
        def validate(target):
            if len(target)!=6 or not all(map(math.isfinite,target)) or worker._out_of_range(target):
                raise RuntimeError('预设关节角无效或超限')

        def preset(target):
            validate(target)
            self.check()
            self.started = True
            worker._cmd_joints(list(target),self.speed,self.torque,True,False)
            wait = worker._pending_wait
            if not wait:
                raise RuntimeError('控制台拒绝姿势指令')
            worker._pending_wait = None
            stable = 0
            while time.monotonic()<wait['deadline']:
                pos,vel = feedback()
                stable = stable+1 if error(pos,target)<=wait['tolerance'] and vel<.07 else 0
                if stable>=4:
                    worker.log(f'预设已到位，最大偏差 {error(pos,target):.4f} rad')
                    return
                time.sleep(.018)
            raise RuntimeError('预设姿势到位超时')

        validate(self.target)
        start,velocity = feedback()
        if velocity>.08 or error(start,worker._hold_target)>.05:
            raise RuntimeError(f'请先停止其他动作并保持位置：速度 {velocity:.3f} rad/s，偏差 {error(start,worker._hold_target):.4f} rad')
        if self.action!='shake':
            preset(self.target)
            return
        validate(self.default)
        if error(start,self.target)>.05:
            raise RuntimeError('尚未到达姿势 4')
        for side in (-1,1):
            edge = start[:]
            edge[5] += side*self.amp
            validate(edge)
        if float(r.velocity_limits[5])<1.0:
            raise RuntimeError('预设摇摆超出速度限制')

        # Use the console's own wrist sequence. Observe each native wait and
        # forward measured angles; no second trajectory or serial connection.
        reached = 0
        def wait_wrist(target,tolerance,timeout):
            nonlocal reached
            deadline = time.monotonic()+timeout
            stable_since = None
            while time.monotonic()<deadline:
                pos,vel = feedback()
                worker.stageEvent.emit(self,'angle',math.degrees(pos[5]-start[5]))
                on_target = error(pos,target)<=tolerance
                if reached==2*CYCLES:
                    if on_target and vel<.07:
                        stable_since = stable_since or time.monotonic()
                    else:
                        stable_since = None
                    on_target = stable_since is not None and time.monotonic()-stable_since>=.32
                if on_target:
                    reached += 1
                    return True
                time.sleep(.012)
            return False
        self.check()
        self.started = True
        worker._wait_position = wait_wrist
        try:
            worker._cmd_wrist_shake(20.,PERIOD,CYCLES,self.torque)
        finally:
            del worker._wait_position
        self.check()
        if reached!=2*CYCLES+1:
            raise RuntimeError('摇摆未完成')
        worker.stageEvent.emit(self,'angle',0.)
        worker.stageEvent.emit(self,'pause',0.)
        worker.log(f'摇签完成，停稳后等待 {HOLD_SECONDS:g} 秒回默认姿势')
        # Wait until the arm is truly at rest, then time the hold from that
        # moment. Any disturbance only restarts the hold timer; it never
        # cancels the return, so the arm always goes back to the default pose.
        hold_begin = time.monotonic()
        still_since = None
        while True:
            self.check()
            pos,vel = feedback()
            now = time.monotonic()
            if error(pos,start)<=.05 and vel<=.12:
                still_since = still_since or now
                if now-still_since>=HOLD_SECONDS:
                    break
            else:
                still_since = None
            if now-hold_begin>=HOLD_TIMEOUT:
                worker.log('等待停稳超时，仍执行回默认姿势')
                break
            time.sleep(.035)
        self.check()
        worker.stageEvent.emit(self,'return',0.)
        worker.log('开始回默认姿势')
        for attempt in range(3):
            try:
                preset(self.default)
                break
            except InterruptedError:
                raise
            except Exception as exc:
                worker.log(f'回默认姿势第 {attempt+1} 次失败：{exc}')
                if attempt==2:
                    raise
                time.sleep(.4)

def execute(worker, job):
    if isinstance(job,Probe):
        job.run(worker)
        return
    event = 'done' if job.action == 'shake' else 'posed'
    try:
        job.run(worker)
    except Exception as exc:
        event = 'cancelled' if isinstance(exc, InterruptedError) else 'fault'
        worker.log('千问娘：'+str(exc))
        if job.started:
            worker._hold_target = None
            if not worker._hold_current(job.torque):
                worker.log('千问娘：位置保持失败，请立即检查设备')
                event = 'fault'
    worker.stageEvent.emit(job, event, 0.)


class Stage(QtCore.QObject):
    def __init__(self, win, tabs):
        super().__init__(win)
        self.win, self.tabs = win, tabs
        self.job = self.number = None
        self.ready = self.posed = False
        self.home_after = False
        self.home_retries = 0
        self.socket = QtWebSockets.QWebSocket()
        self.socket.setProxy(QtNetwork.QNetworkProxy(QtNetwork.QNetworkProxy.NoProxy))
        self.socket.textMessageReceived.connect(self.receive)
        self.socket.disconnected.connect(self.lost)
        self.timer = QtCore.QTimer(self)
        self.timer.setInterval(200)
        self.timer.timeout.connect(self.tick)
        row = QtWidgets.QHBoxLayout()
        self.toggle = QtWidgets.QCheckBox('千问娘联动')
        self.toggle.setEnabled(False)
        self.toggle.toggled.connect(self.enable)
        self.amp = QtWidgets.QSpinBox()
        self.amp.setRange(20,20)
        self.amp.setValue(20)
        self.amp.setSuffix('°')
        self.status = QtWidgets.QLabel('未启用')
        row.addWidget(self.toggle)
        row.addWidget(QtWidgets.QLabel('对话 → 姿势 4    确认 → 0.5 s × 3 次 → 等 5 s 回默认    幅度 ±'))
        row.addWidget(self.amp)
        self.home = QtWidgets.QPushButton('平稳回默认姿势')
        self.home.setToolTip('仅移动六个关节，保持夹爪设置，到位后保持位置。')
        self.home.setEnabled(False)
        self.home.clicked.connect(self.return_home)
        row.addWidget(self.home)
        row.addStretch()
        row.addWidget(self.status)
        win.centralWidget().layout().insertLayout(2, row)
        win.worker.stageEvent.connect(self.progress)
        win.worker.robotConnected.connect(lambda _: self.toggle.setEnabled(True))
        win.worker.robotConnected.connect(lambda _: self.home.setEnabled(True))
        win.worker.robotConnected.connect(lambda _: win.worker.submit('stage',Probe()))
        win.worker.robotDisconnected.connect(self.disconnected)
        win.stop_btn.clicked.connect(self.disable)
        win.disconnect_btn.clicked.connect(self.disable)

    def disconnected(self):
        self.disable()
        self.toggle.setEnabled(False)
        self.home.setEnabled(False)

    def disable(self):
        if self.job:
            self.job.cancel.set()
        self.toggle.setChecked(False)

    def return_home(self):
        w = self.win
        i = w._default_pose_row()
        if (i<0 or self.job or self.ready or self.toggle.isChecked() or not w.info
                or w.worker._stream or w.worker._pending_wait or w.worker.manual_busy
                or w.worker._hold_target is None or not w.worker._queue.empty()):
            self.status.setText('请检查默认姿势、联动或当前动作')
            return
        pose = w.poses[i]
        self.job = Move(0,'home',pose['joints'],self.amp.value(),
                        min(.23,w.joint_vel_spin.value()),min(60,w.joint_tq_spin.value()))
        self.status.setText('正在回到默认'+pose['name'])
        w.append_log('千问娘：平稳回默认'+pose['name']+'，保留夹爪设置')
        for item in (self.home,self.toggle,self.tabs,w.zero_btn,w.brake_btn):
            item.setEnabled(False)
        self.timer.start()
        w.worker.submit('stage',self.job)

    def lost(self):
        if self.toggle.isChecked():
            self.disable()
            self.status.setText('联动中断，请检查网页服务和日志')

    def enable(self, checked):
        w = self.win
        if not checked:
            if self.job:
                self.job.cancel.set()
            elif self.ready and self.number is None:
                self.send('disabled')
            self.timer.stop()
            self.ready = self.posed = False
            self.number = None
            self.socket.close()
            self.status.setText('未启用')
            self.tabs.setEnabled(True)
            self.home.setEnabled(bool(w.info))
            self.amp.setEnabled(True)
            w.brake_btn.setEnabled(bool(w.info))
            w.zero_btn.setEnabled(bool(w.info))
            return
        idx = w._default_pose_row()
        default_id = w.poses[idx]['id'] if idx>=0 else None
        pose = next((p for p in w.poses if p['id']==POSE_ID and p['name'].replace(' ','')=='姿势4'), None)
        if pose is None:
            pose = next((p for p in w.poses if p['id']!=default_id), None)
        if (not pose or not w.info or w.info['motor_count']!=6 or self.job
                or w.worker._stream or w.worker._pending_wait or not w.worker._queue.empty()
                or w.worker.manual_busy or w.worker._hold_target is None):
            self.disable()
            self.status.setText('请检查目标姿势、连接和当前动作')
            return
        if idx<0 or default_id==pose['id']:
            self.disable()
            self.status.setText('请先设置独立的默认姿势')
            return
        self.default = tuple(w.poses[idx]['joints'])
        self.target_id = pose['id']
        self.target = tuple(pose['joints'])
        self.speed = min(w.joint_vel_spin.value(),.3)
        self.torque = min(w.joint_tq_spin.value(),60)
        self.amplitude = self.amp.value()
        summary = ' / '.join(f'{math.degrees(v):.1f}°' for v in self.target)
        msg = (f'开启对话后自动前往「{pose["name"]}」（{summary}）。\n'
               f'确认抽签后关节 6 摇摆 ±{self.amplitude}°，周期 0.5 秒，共 3 次。停稳后等 5 秒自动回默认姿势，保持夹爪。\n'
               '请确认签筒已固定、整段路径无人且无遮挡、急停可用。\n是否允许本次展台联动？')
        if QtWidgets.QMessageBox.question(w,'启用千问娘联动',msg,
                QtWidgets.QMessageBox.Yes|QtWidgets.QMessageBox.No,
                QtWidgets.QMessageBox.No)!=QtWidgets.QMessageBox.Yes:
            self.disable()
            return
        self.tabs.setEnabled(False)
        self.home.setEnabled(False)
        self.amp.setEnabled(False)
        w.brake_btn.setEnabled(False)
        w.zero_btn.setEnabled(False)
        self.status.setText('连接千问娘…')
        self.last = time.monotonic()
        auth = dict(client=secrets.token_hex(32), server=secrets.token_hex(32))
        self.proof = auth['server']
        try:
            KEYFILE.write_text(json.dumps(auth),encoding='utf-8')
            request = QtNetwork.QNetworkRequest(QtCore.QUrl(URL))
            request.setRawHeader(b'Authorization', ('Bearer '+auth['client']).encode())
            self.timer.start()
            self.socket.open(request)
        except Exception as exc:
            w.append_log(str(exc))
            self.lost()

    def send(self, event, **data):
        self.socket.sendTextMessage(json.dumps(dict(event=event,round=self.number,**data)))

    def tick(self):
        if self.job and self.job.action=='home':
            self.job.beat = time.monotonic()
            if self.ready:
                self.send('beat')
            return
        if time.monotonic()-self.last>1.2:
            self.lost()
        elif self.ready:
            self.send('beat')

    def receive(self, raw):
        if not self.toggle.isChecked():
            return
        try:
            packet = json.loads(raw)
            action, number = packet['action'], packet.get('round')
            if not self.ready:
                if action!='hello' or not secrets.compare_digest(packet['proof'],self.proof):
                    raise ValueError('网页服务身份校验失败')
                self.ready = True
                self.send('ready')
                self.status.setText('已联动 · 等待对话')
                return
            if action=='beat':
                self.last = time.monotonic()
                if self.job:
                    self.job.beat = self.last
                return
            if type(number)!=int or number<=0:
                raise ValueError('轮次无效')
            if action=='cancel':
                if self.job and self.number==number:
                    self.job.cancel.set()
                    self.home_after = True
                elif not self.job:
                    self.number, self.posed = number, False
                    self.send('cancelled')
                    self.number = None
                    self.status.setText('已联动 · 等待对话')
                    self._home_if_needed()
                return
            if self.job or time.monotonic()-self.last>1.1:
                raise ValueError('控制台忙或通信超时')
            if action=='pose' and self.number is None:
                self.number = number
                label = '前往姿势 4'
            elif action=='shake' and number==self.number and self.posed:
                self.posed = False
                label = '正在摇签'
            else:
                raise ValueError('动作顺序无效')
            self.status.setText(label)
            self.win.append_log('千问娘：'+label)
            self.job = Move(number,action,self.target,self.amplitude,self.speed,self.torque)
            self.job.default = self.default
            self.win._select_pose_by_id(self.target_id)
            self.win.worker.submit('stage',self.job)
        except Exception as exc:
            self.win.append_log(str(exc))
            self.lost()

    def _home_if_needed(self):
        w = self.win
        wk = w.worker
        if (not w.info or self.job or not self.toggle.isChecked() or wk._stream
                or wk._pending_wait or wk.manual_busy or wk._hold_target is None
                or not wk._queue.empty()):
            return
        try:
            q = [float(v) for v in wk.robot.get_current_pos()]
            if max(abs(a-b) for a,b in zip(q, self.default))<=.05:
                return
            job = Move(0,'home',self.default,self.amplitude,self.speed,self.torque)
        except Exception as exc:
            wk.log('千问娘：回默认检查失败 '+str(exc))
            return
        self.job = job
        self.status.setText('对话结束，正在回默认姿势')
        wk.log('千问娘：对话结束，回默认姿势')
        for item in (self.home,self.toggle,w.zero_btn,w.brake_btn):
            item.setEnabled(False)
        wk.submit('stage', job)

    def progress(self, job, event, angle):
        if job is not self.job:
            return
        if event in ('pause','return'):
            self.status.setText('5 秒后回默认姿势' if event=='pause' else '正在回默认姿势')
            if event=='return':
                self.win._select_pose_by_id(self.win.default_pose_id)
            return
        if event=='angle':
            if self.ready and not job.cancel.is_set():
                self.send('angle',roll=round(angle,3))
            return
        self.job = None
        if job.action=='home':
            self.tabs.setEnabled(True)
            for item in (self.home,self.toggle,self.win.zero_btn,self.win.brake_btn):
                item.setEnabled(bool(self.win.info))
            if self.toggle.isChecked():
                self.timer.start()
                self.status.setText('已联动 · 等待对话' if event=='posed' else '回默认姿势中断，请检查日志')
            else:
                self.timer.stop()
                self.status.setText('默认姿势已到位' if event=='posed' else '回默认姿势中断，请检查日志')
            if event=='posed':
                self.home_retries = 0
            elif self.toggle.isChecked() and self.home_retries<3:
                self.home_retries += 1
                QtCore.QTimer.singleShot(700, self._home_if_needed)
            return
        if not self.ready:
            return
        if job.cancel.is_set() and event!='fault':
            event = 'cancelled'
        self.send(event)
        self.posed = event=='posed'
        if not self.posed:
            self.number = None
        if event=='fault':
            self.lost()
            return
        label = {'posed':'姿势 4 已到位','cancelled':'已取消','done':'摇签完成，默认姿势已到位'}[event]
        self.win.append_log('千问娘：'+label)
        self.status.setText('已联动 · '+label)
        if event=='cancelled' and self.home_after:
            self.home_after = False
            QtCore.QTimer.singleShot(600, self._home_if_needed)
