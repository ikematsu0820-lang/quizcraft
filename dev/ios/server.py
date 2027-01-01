# 作業用: 画面のファイルを配り、試験（XCUITest）からの命令をページへ渡す
import http.server, json, queue, threading, sys, os
os.chdir(sys.argv[1]); LOG=open(sys.argv[2],'a',buffering=1)
QS={'b':queue.Queue(),'a':queue.Queue()}; R={}; EV={}; N=[0]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def end_headers(self): self.send_header('Cache-Control','no-store'); super().end_headers()
    def out(self,b,c=200): self.send_response(c); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path.startswith('/cmd'):
            try: self.out(json.dumps(QS[self.path[-1]].get(timeout=8)).encode())
            except queue.Empty: self.out(b'null')
            except Exception: pass
        else: super().do_GET()
    def do_POST(self):
        b=self.rfile.read(int(self.headers.get('Content-Length',0))).decode()
        if self.path.startswith('/run'):
            N[0]+=1; i=str(N[0]); EV[i]=threading.Event(); QS[self.path[-1]].put({'id':i,'js':b})
            ok=EV[i].wait(25); r=R.get(i,'(timeout)'); LOG.write('>> '+b[:160].replace('\n',' ')+'\n   '+r[:6000]+'\n'); self.out(r.encode())
        elif self.path.startswith('/res'):
            i=self.path.split('=')[1]; R[i]=b
            if i in EV: EV[i].set()
            self.out(b'ok')
        else: LOG.write('## '+b+'\n'); self.out(b'ok')
http.server.ThreadingHTTPServer(('0.0.0.0',8765),H).serve_forever()
