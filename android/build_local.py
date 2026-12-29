"""Build and verify a local debug APK using Android SDK 36 and a JDK, without Gradle."""
from pathlib import Path
import os, shutil, subprocess, sys, tempfile, zipfile
from xml.etree import ElementTree as ET

ROOT=Path(__file__).resolve().parent
SRC=ROOT/'app/src/main'
FILES='index.html app.js language.js coins.js style.css lion-mark.svg lion.png scales.png'.split()

def build(sdk,jdk):
    tools=sdk/'build-tools/36.0.0'
    platform=sdk/'platforms/android-36/android.jar'
    def run(*args):
        subprocess.run([str(a) for a in args],check=True)
    def java(tool,*args):
        run(jdk/'bin'/tool,*args)
    def android(tool,*args):
        java('java','-Dfile.encoding=UTF-8','-cp',tools/'lib'/(tool+'.jar'),'com.android.tools.r8.D8' if tool=='d8' else 'com.android.apksigner.ApkSignerTool',*args)
    for required in (platform, tools/'aapt2.exe', tools/'lib/d8.jar',tools/'lib/apksigner.jar'):
        if not required.is_file():raise SystemExit('Missing SDK component '+str(required))
    out=ROOT/'app/build/outputs/apk/debug'
    out.mkdir(parents=True,exist_ok=True)
    keystore=ROOT/'local-debug.keystore'
    with tempfile.TemporaryDirectory(dir=out) as temp:
        work=Path(temp)
        assets=work/'assets'
        classes=work/'classes'
        assets.mkdir()
        classes.mkdir()
        for name in FILES:shutil.copyfile(ROOT.parent/name,assets/name)
        manifest=work/'AndroidManifest.xml'
        manifest.write_text((SRC/'AndroidManifest.xml').read_text().replace('<manifest ','<manifest package="et.onebirr" ',1),encoding='utf-8')
        ET.parse(manifest)
        unsigned=work/'unsigned.apk'
        run(tools/'aapt2.exe','compile','--dir',SRC/'res','-o',work/'resources.zip')
        run(tools/'aapt2.exe','link','-I',platform,'--manifest',manifest,'--min-sdk-version',26,
            '--target-sdk-version',36,'--version-code',6,'--version-name','0.6','-A',assets,'-o',unsigned,work/'resources.zip')
        java('javac','--release',17,'-encoding','UTF-8','-classpath',platform,'-d',classes,*list(SRC.rglob('*.java')))
        java('jar','cf',work/'code.jar','-C',classes,'.')
        android('d8','--min-api',26,'--lib',platform,'--output',work,work/'code.jar')
        with zipfile.ZipFile(unsigned,'a') as apk:
            apk.write(work/'classes.dex','classes.dex')
        run(tools/'zipalign.exe','-f',4,unsigned,work/'aligned.apk')
        if not keystore.exists():
            java('keytool','-genkeypair','-keystore',keystore,'-storepass','android','-keypass','android',
                '-alias','androiddebugkey','-dname','CN=1 Birr Local Debug','-keyalg','RSA','-keysize',2048,'-validity',10000)
        signed=work/'signed.apk'
        android('apksigner','sign','--ks',keystore,'--ks-pass','pass:android','--ks-key-alias','androiddebugkey','--out',signed,work/'aligned.apk')
        android('apksigner','verify','--verbose',signed)
        with zipfile.ZipFile(signed) as apk:
            assert apk.testzip() is None
            for name in FILES:assert apk.read('assets/'+name)==(assets/name).read_bytes()
        result=out/'1-Birr-debug.apk'
        signed.replace(result)
        print(result)
if __name__=='__main__':
    build(Path(sys.argv[1]),Path(sys.argv[2]))

