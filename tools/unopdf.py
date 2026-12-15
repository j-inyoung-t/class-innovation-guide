import sys, time, subprocess, os, tempfile
sys.path.insert(0,'/root/.claude/skills/synced/db1070e9-f674-45b5-80b4-dee3e669551a_d9f5077a-847d-441c-9b98-6697f7e98786/pptx/scripts')
from office.soffice import get_soffice_env
src,dst=os.path.abspath(sys.argv[1]),os.path.abspath(sys.argv[2])
prof=tempfile.mkdtemp(prefix='lo_prof_')
p=subprocess.Popen(['soffice',f'-env:UserInstallation=file://{prof}','--headless','--invisible','--norestore','--accept=socket,host=127.0.0.1,port=2002;urp;'],env=get_soffice_env(),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
import uno
from com.sun.star.beans import PropertyValue
def pv(n,v): x=PropertyValue(); x.Name=n; x.Value=v; return x
ctx=None
for i in range(60):
    try:
        lc=uno.getComponentContext(); r=lc.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver',lc)
        ctx=r.resolve('uno:socket,host=127.0.0.1,port=2002;urp;StarOffice.ComponentContext'); break
    except Exception: time.sleep(1)
smgr=ctx.ServiceManager; desk=smgr.createInstanceWithContext('com.sun.star.frame.Desktop',ctx)
doc=desk.loadComponentFromURL(uno.systemPathToFileUrl(src),'_blank',0,(pv('Hidden',True),))
n=0
def fix_text(t):
    global n
    try: en=t.createEnumeration()
    except Exception: return
    while en.hasMoreElements():
        par=en.nextElement()
        try:
            par.setPropertyValue('ParaIsCharacterDistance',False); n+=1
        except Exception: pass
def walk(sh):
    if sh.supportsService('com.sun.star.drawing.GroupShape'):
        for i in range(sh.getCount()): walk(sh.getByIndex(i))
        return
    if sh.supportsService('com.sun.star.drawing.TableShape'):
        m=sh.Model
        for r in range(m.Rows.Count):
            for c in range(m.Columns.Count):
                fix_text(m.getCellByPosition(c,r))
        return
    if hasattr(sh,'createEnumeration') or sh.supportsService('com.sun.star.drawing.Text'):
        fix_text(sh)
pages=doc.DrawPages
for i in range(pages.Count):
    pg=pages.getByIndex(i)
    for j in range(pg.Count): walk(pg.getByIndex(j))
doc.storeToURL(uno.systemPathToFileUrl(dst),(pv('FilterName','impress_pdf_Export'),))
doc.close(True)
print('paragraphs fixed',n)
try: desk.terminate()
except Exception: pass
p.wait(timeout=30)
