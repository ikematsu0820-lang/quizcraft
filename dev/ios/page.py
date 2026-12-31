# 作業用: index.html に偽の Firebase と命令の受け口を入れた ios.html を作る
import re,sys
s=open('index.html',encoding='utf8').read()
s=re.sub(r'<script src="https://www.gstatic.com/firebasejs[^>]*></script>','',s)
t=open(sys.argv[1],encoding='utf8').read()
seed=re.search(r'const seed = (\(many\) => \{[\s\S]*?\n\});',t).group(1)
rec=re.search(r'const REC = (\(\) => \{[\s\S]*?\n\});',t).group(1)
s=s.replace('<head>','<head><script src="dev/fakefb.js"></script>',1)
s=s.replace('</body>','''<script>window.__seed=%s;(%s)();
window.addEventListener('error',e=>fetch('/log',{method:'POST',body:'ERR '+e.message}));
(async function loop(){ for(;;){ try{ const c=await (await fetch('/cmd?'+(location.pathname.includes('before')?'b':'a'))).json(); if(!c) continue; let r; try{ r=await (0,eval)('(async()=>{'+c.js+'})()'); r=typeof r==='string'?r:JSON.stringify(r===undefined?null:r);}catch(e){r='EX '+e.message;} await fetch('/res?id='+c.id,{method:'POST',body:r}); }catch(e){ await new Promise(r=>setTimeout(r,300)); } } })();
</script></body>'''%(seed,rec),1)
open('ios.html','w',encoding='utf8').write(s)
