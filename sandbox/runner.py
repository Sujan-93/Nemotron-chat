import base64, json, os, pathlib, stat, subprocess, threading

def main():
    p=subprocess.Popen(['python','-I','-B','/input/main.py'],stdout=subprocess.PIPE,stderr=subprocess.PIPE,cwd='/output')
    bufs=[bytearray(),bytearray()]
    def read(pipe,buf):
        while True:
            part=pipe.read(4096)
            if not part:break
            if len(buf)<32000:buf.extend(part[:32000-len(buf)])
    threads=[threading.Thread(target=read,args=(pipe,buf),daemon=True) for pipe,buf in zip((p.stdout,p.stderr),bufs)]
    for t in threads:t.start()
    try:code=p.wait(timeout=16)
    except subprocess.TimeoutExpired:p.kill();p.wait();code=124;bufs[1].extend(b'\nExecution timed out.')
    for t in threads:t.join(timeout=0.5)
    files=[];total=0
    for f in sorted(pathlib.Path('/output').iterdir()):
        if len(files)>=4 or total>=1500000:break
        if f.suffix.lower() not in {'.png','.jpg','.jpeg','.csv','.txt','.json','.pdf','.docx','.xlsx'} or not f.name.isascii() or not all(c.isalnum() or c in '._-' for c in f.name) or len(f.name)>80:continue
        try:
            fd=os.open(f,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
            with os.fdopen(fd,'rb') as stream:
                st=os.fstat(stream.fileno())
                if not stat.S_ISREG(st.st_mode) or st.st_size>1000000 or total+st.st_size>1500000:continue
                raw=stream.read(1000001)
                if len(raw)>1000000:continue
                total+=len(raw);files.append({'name':f.name,'base64':base64.b64encode(raw).decode('ascii')})
        except OSError:continue
    print(json.dumps({'stdout':bufs[0].decode('utf-8','replace'),'stderr':bufs[1].decode('utf-8','replace'),'exitCode':code,'files':files}))
if __name__=='__main__':main()
