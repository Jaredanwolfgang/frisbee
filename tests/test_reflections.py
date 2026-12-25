import base64
import http.client
import io
import json
import unittest

from PIL import Image
import test_stats_api as fixture


class TrainingPostsTest(unittest.TestCase):
    start = fixture.StatsAPITest.start
    tearDown = fixture.StatsAPITest.tearDown
    exchange = fixture.StatsAPITest.exchange
    request = fixture.StatsAPITest.request
    player = fixture.StatsAPITest.player
    login = fixture.StatsAPITest.login

    def setUp(self):
        fixture.StatsAPITest.setUp(self)
        self.a, self.b = self.player('甲', 1), self.player('乙', 2)
        self.first, self.second = self.login('甲'), self.login('乙')
        tid = self.request('POST', '/api/stats/trainings', {'name': '队内训练'})[1]['training']['id']
        self.path = '/api/stats/trainings/' + tid + '/reflections'
        self.body = dict(expectedPlayer=self.a, expectedUpdated=0, title='今天的收获', text='**更多无盘跑动**')

    def member(self, method='GET', data=None, cookie=None, path=None):
        return self.request(method, path or self.path, data, auth=False, extra={'Cookie': cookie or self.first})

    def test_visibility_version_and_authorship(self):
        for admin in (True, False):
            self.assertEqual(self.request('GET', self.path, auth=admin)[0], 401)
            self.assertEqual(self.request('PUT', self.path, self.body, auth=admin)[0], 401)
        self.assertEqual(self.request('PUT', self.path, self.body, False,
                                      {'Cookie': self.first, 'Origin': 'https://evil.example'})[0], 403)
        self.assertEqual(self.member('PUT', self.body)[0], 200)
        post, = self.member(cookie=self.second)[1]['posts']
        self.assertEqual((post['text'], post['player']), (self.body['text'], self.a))
        for cookie in (self.first, self.second):
            snap = self.member(path='/api/stats', cookie=cookie)[1]
            self.assertEqual(snap['trainings'][0]['hasReflection'], cookie == self.first)
            self.assertNotIn(self.body['text'], json.dumps(snap, ensure_ascii=False))
        self.assertEqual(self.member('PUT', self.body)[0], 409)
        edit = dict(self.body, expectedUpdated=post['updated'], text='新版本')
        for method in ('PUT', 'DELETE'):
            self.assertEqual(self.member(method, edit, self.second)[0], 409)
        self.assertEqual(self.member('PUT', edit)[0], 200)
        self.assertEqual(self.member('DELETE', edit)[0], 409)
        post, = self.member()[1]['posts']
        self.assertEqual(post['text'], '新版本')
        self.assertEqual(self.member('DELETE', dict(edit, expectedUpdated=post['updated']))[0], 200)
        self.assertEqual(self.member()[1]['posts'], [])
        self.assertFalse(self.member(path='/api/stats')[1]['trainings'][0]['hasReflection'])

    def test_one_recompressed_photo_and_protected_urls(self):
        for invalid in ({'text': '  '}, {'text': '字'*5001}, {'title': '字'*81}, {'photos': []},
                        {'photo': ['two', 'images']}, {'photo': 'not a photo'}, {'photo': 'A'*1400001}):
            self.assertEqual(self.member('PUT', {**self.body, **invalid})[0], 400)
        src = io.BytesIO()
        exif = Image.Exif()
        exif[270] = 'hidden device information'
        Image.new('RGB', (1800, 900), 'navy').save(src, 'JPEG', exif=exif)
        upload = dict(self.body, photo=base64.b64encode(src.getvalue()).decode())
        self.assertEqual(self.member('PUT', upload)[0], 200)
        post, = self.member()[1]['posts']
        path = '/' + post['photo']
        self.assertEqual(self.request('GET', path, auth=False)[0], 401)
        self.assertEqual(self.request('GET', path)[0], 401)
        conn = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=5)
        conn.request('GET', path, headers={'Cookie': self.second})
        response = conn.getresponse()
        blob = response.read()
        conn.close()
        self.assertEqual(response.status, 200)
        self.assertIn('no-store', response.getheader('Cache-Control'))
        self.assertLessEqual(len(blob), 240*1024)
        with Image.open(io.BytesIO(blob)) as image:
            self.assertEqual((image.size, image.format), ((1440, 720), 'JPEG'))
            self.assertFalse(image.getexif())
        self.assertEqual(self.member('PUT', dict(self.body, expectedUpdated=post['updated']))[0], 200)
        retained, = self.member()[1]['posts']
        self.assertEqual(retained['photo'], post['photo'])
        self.assertEqual(self.member('PUT', dict(self.body, expectedUpdated=retained['updated'], photo=None))[0], 200)
        self.assertEqual(self.member(path=path)[0], 404)
        removed, = self.member()[1]['posts']
        self.assertFalse(removed['photo'])
        self.assertEqual(self.member('PUT', dict(upload, expectedUpdated=removed['updated']))[0], 200)
        self.assertEqual(self.request('DELETE', self.path.rsplit('/', 1)[0])[0], 200)
        self.assertEqual(self.member(path=path)[0], 404)
        self.assertEqual(self.member()[0], 404)
