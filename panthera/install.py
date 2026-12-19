"""Install the small desktop hooks, retaining the original console and pose file."""
import os
from pathlib import Path
import shutil


def patched(src):
    changes = [
        ('    stallAlert = QtCore.pyqtSignal(str)', '''    stallAlert = QtCore.pyqtSignal(str)
    stageEvent = QtCore.pyqtSignal(object, str, float)
    manual_busy = False

    def _cmd_stage(self, job):
        from qianwen_stage import execute
        execute(self, job)'''),
        ('                fn(*args)', '''                self.manual_busy = name != "stage"
                fn(*args)'''),
        ('                    self.commandDone.emit(name, False, str(e))',
         '''                    self.commandDone.emit(name, False, str(e))
            finally:
                self.manual_busy = False'''),
        ('        lay.addWidget(tabs, 1)', '''        lay.addWidget(tabs, 1)
        from qianwen_stage import Stage
        self.stage = Stage(self, tabs)'''),
        ('    def closeEvent(self, ev):', '''    def closeEvent(self, ev):
        self.stage.disable()'''),
        ('''    app = QtWidgets.QApplication(sys.argv)
    win = MainWindow()
    win.show()
    app.exec_()''', '''    app = QtWidgets.QApplication(sys.argv)
    auto = '--stage-auto' in sys.argv
    win = MainWindow()
    win.show()
    if auto:
        logfile = open(str(Path(__file__).resolve().parent.parent / 'stage-auto.log'), 'a', encoding='utf-8')
        win.worker.logLine.connect(lambda s: (logfile.write(s + chr(10)), logfile.flush()))
        QtWidgets.QMessageBox.question = lambda *a, **k: QtWidgets.QMessageBox.Yes
        QtCore.QTimer.singleShot(600, win.on_connect_clicked)
        probe = QtCore.QTimer(win)
        probe.setInterval(200)
        since = {'t': 0.0, 'done': False}

        def _auto_link():
            if not win.info:
                since['t'] = 0.0
                return
            if not since['t']:
                since['t'] = time.monotonic()
            if (not since['done'] and time.monotonic() - since['t'] > 2.0 and win.stage.toggle.isEnabled()
                    and not win.stage.toggle.isChecked() and not win.stage.job
                    and win.worker._pending_wait is None and win.worker._queue.empty()):
                win.stage.toggle.setChecked(True)
                since['done'] = True
                probe.stop()

        probe.timeout.connect(_auto_link)
        probe.start()
    app.exec_()'''),

    ]
    for old, new in changes:
        if src.count(old) != 1:
            raise RuntimeError('控制台版本不匹配，未安装：'+old)
        src = src.replace(old, new)
    return src


def install(folder):
    desktop = folder/'panthera_desktop.py'
    plugin = folder/'qianwen_stage.py'
    source = Path(__file__).with_name(plugin.name)
    old = desktop.read_text('utf-8')
    new = old if 'from qianwen_stage import Stage' in old else patched(old)
    compile(new, str(desktop), 'exec')
    compile(source.read_text('utf-8'), str(plugin), 'exec')
    if new!=old:
        backup = desktop.with_suffix('.py.before-qianwen')
        if not backup.exists():
            shutil.copy2(desktop, backup)
    tmp = plugin.with_suffix('.py.tmp')
    shutil.copyfile(source,tmp)
    tmp.replace(plugin)
    if new!=old:
        tmp = desktop.with_suffix('.py.tmp')
        tmp.write_text(new,encoding='utf-8')
        tmp.replace(desktop)
    print('Installed:',desktop)


if __name__=='__main__':
    install(Path(os.environ['LOCALAPPDATA'])/'PantheraHT'/'app')
