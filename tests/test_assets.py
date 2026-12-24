import base64
import importlib.util
import json
import re
import shutil
import tempfile
import unittest
import zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('assets',ROOT/'scripts/prepare-assets.py')
assets=importlib.util.module_from_spec(spec);spec.loader.exec_module(assets)

class AssetTest(unittest.TestCase):
 def test_release_urls_are_versioned_idempotent_and_change_with_content(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)/'dist';shutil.copytree(ROOT/'dist',root)
   (root/'._app.js').write_bytes(b'legacy filesystem metadata')
   first=assets.prepare(root);html=(root/'index.html').read_text()
   self.assertFalse((root/'assets'/first/'._app.js').exists())
   self.assertRegex(first,r'^[0-9a-f]{16}$')
   self.assertIn('data-assets-version="'+first+'"',html)
   for name in ['palette.css','styles.css','club.css','christmas.css','night.css','chiikawa.css','theme-wheel.css','typography.css','theme.js','theme-wheel.js','read-cache.js','app.js','ai-ui.js','mobile-ui.js','tiga-logo.png','guest-ultraman.svg']:
    if not name.endswith('.js'):self.assertIn('assets/'+first+'/'+name,html)
    self.assertEqual((root/'assets'/first/name).read_bytes(),(root/name).read_bytes())
   self.assertEqual((root/'assets'/first/'fonts/Oxanium-OFL.txt').read_bytes(),(root/'fonts/Oxanium-OFL.txt').read_bytes())
   club=(root/'palette.css').read_text()+(root/'club.css').read_text()+(root/'christmas.css').read_text()+(root/'night.css').read_text()+(root/'chiikawa.css').read_text()
   for name in ['fonts/fugaz-one-latin.woff2','fonts/FugazOne-OFL.txt','disc-trail.svg',
                'fonts/berkshire-swash-latin.woff2','fonts/BerkshireSwash-OFL.txt',
                'fonts/fusion-pixel-zh-hans.woff2','fonts/FusionPixel-LICENSES.txt',
                'fonts/mochiy-pop-sky.woff2','fonts/MochiyPopOne-OFL.txt','chiikawa.svg','sky-hachiware.svg','sky-usagi.svg','sky-disc.svg','sky-flower.svg',
                'christmas-tiga.webp','christmas-trim.svg','holly.svg','night-dragon.svg','night-traces.svg']:
    if not name.endswith('.txt'):self.assertIn(name,club)
    self.assertEqual((root/'assets'/first/name).read_bytes(),(root/name).read_bytes())
   logo='assets/'+first+'/tiga-logo.png'
   self.assertIn('<link rel="icon" type="image/png" sizes="256x256" href="'+logo+'">',html)
   self.assertIn('<link rel="apple-touch-icon" href="'+logo+'">',html)
   self.assertIn('<img class="tiga-brand" src="'+logo+'"',html)
   self.assertNotIn('tiga-icon.svg',html)
   self.assertEqual(html.count('<script src='),3)
   self.assertIn('assets/'+first+'/theme.js',html)
   self.assertIn('assets/'+first+'/tide.css',html)
   self.assertIn('id="tide-letters"',html)
   self.assertIn('url("#tide-letters")', (root/'tide.css').read_text())
   self.assertIn('tide-light.svg', (root/'tide.css').read_text())
   self.assertEqual((root/'assets'/first/'tide-light.svg').read_bytes(), (root/'tide-light.svg').read_bytes())
   self.assertIn('assets/'+first+'/dune.css',html)
   for name in ('fonts/tiga-meridian.woff2', 'dune-horizon.svg', 'dune-sun.svg',
                'dune-basin.svg', 'dune-seal.svg', 'dune-corner.svg'):
    self.assertIn(name, (root/'dune.css').read_text())
    self.assertEqual((root/'assets'/first/name).read_bytes(), (root/name).read_bytes())
   self.assertLess(html.index('theme.js'),html.index('<body>'))
   self.assertLess(html.index('club.css'),html.index('christmas.css'))
   self.assertIn('assets/'+first+'/startup.js',html)
   self.assertLess(html.index('startup.js'),html.index('bundle.js'))
   self.assertIn('assets/'+first+'/bundle.js',html)
   order=json.loads((root/'assets'/first/'entrypoints.json').read_text())
   self.assertIn('theme-wheel.js',order)
   self.assertIn('assets/'+first+'/theme-shop.css',html)
   self.assertLess(order.index('theme-shop.js'), order.index('stats.js'))
   self.assertLess(order.index('tap.js'),order.index('dune.js'))
   self.assertLess(order.index('tap.js'),order.index('tide.js'))
   self.assertEqual(order[-1],'app.js')
   bundle=(root/'assets'/first/'bundle.js').read_text()
   self.assertEqual(bundle,'\n;\n'.join('// '+name+'\n'+(root/name).read_text() for name in order))
   with zipfile.ZipFile(root/'assets'/first/'tiga-review-sync.zip') as archive:
    names=['clock.js','manifest.json','native.js','panel.css','tiga-mark.png','panel.js','reminders.js','worker.js']
    names.extend(['post.js','sidebar.js','team.js','threads.js','composer.js'])
    shared=['discussion-text.js','lite-markdown.js','reactions.js','palette.css','reactions.css','fonts/fugaz-one-latin.woff2','fonts/FugazOne-OFL.txt']
    self.assertEqual(sorted(archive.namelist()),sorted(names+shared+['panel.html']))
    for name in shared:
     self.assertEqual(archive.read(name),(root/name).read_bytes())
    for name in names:
     self.assertEqual(archive.read(name),(root/'review-sync'/name).read_bytes())
    self.assertIn(b'href="palette.css"',archive.read('panel.html'))
    manifest=json.loads(archive.read('manifest.json'))
    self.assertEqual(manifest['content_scripts'][0]['matches'],['https://player.bilibili.com/player.html*'])
    self.assertEqual(manifest['content_scripts'][1]['matches'],['https://www.bilibili.com/video/*'])
    self.assertEqual(manifest['content_scripts'][2]['matches'],['https://jaredan.site/frisbee/*'])
    for i in (0,2):
     self.assertEqual(manifest['content_scripts'][i]['run_at'],'document_start')
    self.assertEqual(manifest['permissions'],['sidePanel'])
    self.assertEqual(manifest['host_permissions'],['https://jaredan.site/*'])
    self.assertEqual(manifest['action']['default_icon'],'tiga-mark.png')
    self.assertEqual(manifest['icons']['128'],'tiga-mark.png')
    self.assertEqual(archive.read('tiga-mark.png')[16:24],(128).to_bytes(4,'big')*2)
    self.assertNotIn('tiga-icon.svg',archive.namelist())
    panel=(root/'review-sync/panel.html').read_bytes()
    logo=base64.b64encode((root/'tiga-logo.png').read_bytes())
    self.assertEqual(archive.read('panel.html'),panel.replace(b'src="tiga-logo.png"',b'src="data:image/png;base64,'+logo+b'"'))
    self.assertIn(b'src="data:image/png;base64,',archive.read('panel.html'))
    self.assertIn('下载 Tiga 同步扩展 '+manifest['version'],(root/'video-review.js').read_text())
    self.assertEqual(manifest['side_panel']['default_path'],'panel.html')
    self.assertLess(order.index('review-sync/reminders.js'),order.index('video-review.js'))
   self.assertEqual(assets.prepare(root),first)
   self.assertEqual((root/'index.html').read_text(),html)
   with (root/'app.js').open('a') as f:f.write('\n// revision test\n')
   self.assertNotEqual(assets.prepare(root),first)
   self.assertNotEqual((root/'index.html').read_text(),html)
   self.assertNotEqual((root/'assets'/first/'app.js').read_bytes(),(root/'app.js').read_bytes())

 def test_bilibili_mobile_player_is_allowed_without_opening_arbitrary_frames(self):
  policies=re.findall(r'add_header Content-Security-Policy "([^"]+)" always;', (ROOT/'nginx.conf').read_text())
  self.assertEqual(len(policies),2,'main HTML and fingerprinted assets keep the same policy')
  self.assertEqual(policies[0],policies[1])
  for policy in policies:
   directives={part.strip().split()[0]:part.strip().split()[1:] for part in policy.split(';') if part.strip()}
   self.assertEqual(directives['frame-src'],['https://player.bilibili.com','https://www.bilibili.com/blackboard/webplayer/mbplayer.html'])
   self.assertEqual(directives['media-src'],["'self'",'blob:'])
   self.assertEqual(directives['default-src'],["'self'"])
   self.assertEqual(directives['frame-ancestors'],["'self'"])
