"""Optional trusted-host adapter. Never deploy this on the main app or a shared Docker host.
Use a dedicated VM, HTTPS reverse proxy, strong token, patched Docker, and no host secrets.
The HTTP process needs Docker access; Docker access is root-equivalent. Do not expose it directly.
"""
import base64, hmac, json, os, pathlib, secrets, stat, subprocess, tempfile, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
TOKEN = os.environ.get('PYTHON_SANDBOX_TOKEN', '')
if len(TOKEN) < 32:
    raise SystemExit('Set PYTHON_SANDBOX_TOKEN to a random secret of at least 32 characters.')
IMAGE = os.environ.get('SANDBOX_IMAGE','nemotron-python:local')
SLOTS = threading.BoundedSemaphore(2)
ALLOWED = {'.png','.jpg','.jpeg','.csv','.txt','.json','.pdf','.docx','.xlsx'}

def run(code):
    if not SLOTS.acquire(blocking=False):
        return {'stdout':'','stderr':'Sandbox busy; retry.','exitCode':75,'files':[]}
    name='nd-'+secrets.token_hex(12)
    try:
        with tempfile.TemporaryDirectory(prefix='nd-') as d:
            root=pathlib.Path(d); root.chmod(0o755)
            inp=root/'input'; inp.mkdir(mode=0o755)
            source=inp/'main.py'; source.write_text(code,encoding='utf-8');source.chmod(0o444)
            # Output on a size-limited tmpfs; runner emits bounded JSON before container stops.
            # Container root filesystem is read-only, no host writable mount, no network, no Docker socket.
            cmd=['docker','run','--name',name,'--pull','never','--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--pids-limit','32','--memory','512m','--memory-swap','512m','--cpus','1','--ulimit','nofile=128:128','--ulimit','fsize=1048576:1048576','--log-driver','none','--tmpfs','/tmp:rw,noexec,nosuid,nodev,size=64m,mode=1777','--tmpfs','/output:rw,noexec,nosuid,nodev,size=8m,mode=1777','--mount',f'type=bind,src={inp},dst=/input,readonly','--user','65534:65534','-e','OPENBLAS_NUM_THREADS=1','-e','OMP_NUM_THREADS=1',IMAGE,'python','-I','-B','/opt/runner.py']
            # Store process stdout on disk with a bounded read; stop on excessive output using a pipe reader.
            proc=subprocess.Popen(cmd,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
            captured=[bytearray(),bytearray()]
            def drain(pipe,buf):
                while True:
                    chunk=pipe.read(4096)
                    if not chunk: break
                    cap=2300000 if buf is captured[0] else 32768
                    if len(buf)<cap: buf.extend(chunk[:cap-len(buf)])
            threads=[threading.Thread(target=drain,args=(pipe,buf),daemon=True) for pipe,buf in zip((proc.stdout,proc.stderr),captured)]
            for t in threads:t.start()
            try: exit_code=proc.wait(timeout=20)
            except subprocess.TimeoutExpired:
                subprocess.run(['docker','kill',name],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=5,check=False)
                proc.kill();proc.wait();exit_code=124;captured[1].extend(b'\nExecution timed out.')
            for t in threads:t.join(timeout=1)
            if exit_code==0:
                try:
                    result=json.loads(captured[0]);assert isinstance(result,dict) and isinstance(result.get('files'),list)
                    return result
                except (ValueError,AssertionError):pass
            return {'stdout':'','stderr':captured[1].decode('utf-8','replace') or 'Sandbox runner failed or produced invalid output.','exitCode':exit_code,'files':[]}
    finally:
        try:subprocess.run(['docker','rm','-f',name],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=5,check=False)
        finally:SLOTS.release()
class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path!='/run':return self.send_error(404)
        if not hmac.compare_digest(self.headers.get('Authorization',''), 'Bearer '+TOKEN):return self.send_error(401)
        try:
            self.connection.settimeout(5);size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=80000:return self.send_error(413)
            data=json.loads(self.rfile.read(size));code=data.get('code')
            if not isinstance(code,str) or not 0<len(code)<=16000:return self.send_error(400)
            result=run(code);raw=json.dumps(result).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
        except Exception as e:
            print('Sandbox adapter error:',type(e).__name__,flush=True);self.send_error(500)
    def log_message(self,*args):pass
if __name__=='__main__':
    ThreadingHTTPServer(('127.0.0.1',int(os.environ.get('PORT','8765'))),Handler).serve_forever()
