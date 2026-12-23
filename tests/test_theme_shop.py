from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import unittest
import test_stats_api as fixture


class ThemeShopTest(unittest.TestCase):
    start = fixture.StatsAPITest.start
    tearDown = fixture.StatsAPITest.tearDown
    exchange = fixture.StatsAPITest.exchange
    request = fixture.StatsAPITest.request
    player = fixture.StatsAPITest.player
    login = fixture.StatsAPITest.login

    def setUp(self):
        fixture.StatsAPITest.setUp(self)
        self.a = self.player('甲', 1)
        self.b = self.player('乙', 2)
        self.cookie = self.login('甲')
        self.url = '/api/stats/themes'

    def practice(self, status='completed', day='2025-01-01', present=True):
        tid = self.stats.add_training({'name': '接应训练', 'heldOn': day, 'status': status})['training']['id']
        self.stats.update_training(tid, {'attendees': [self.a] if present else [self.b]})
        return tid

    def change(self, action, theme, **extra):
        return self.request('POST', self.url, {'action': action, 'theme': theme, 'playerId': self.a, **extra},
                            auth=False, extra={'Cookie': self.cookie})

    def test_roll_call_and_permanent_unlock(self):
        self.practice('planned')
        self.practice('cancelled')
        self.practice(present=False)
        self.stats.delete_training(self.practice())
        self.practice(day='2025-01-03')
        first = self.practice()
        self.practice()
        self.practice(day='2025-01-02')
        # 00:01 on January 2 in the team's time zone.
        self.stats.now = lambda: int(datetime(2025, 1, 1, 16, 1, tzinfo=timezone.utc).timestamp() * 1000)
        before = self.stats.snapshot(viewer=self.a)
        self.assertEqual(before['themes']['earned'], 3)
        status, wallet = self.change('redeem', 'dune', cost=0, balance=100)
        self.assertEqual(status, 200)
        self.assertEqual((wallet['balance'], wallet['spent'], wallet['default']), (0, 3, 'classic'))
        self.assertEqual(wallet['visible'], ['classic', 'dune'])
        self.assertEqual(self.change('redeem', 'dune'), (200, wallet))
        self.assertEqual(self.change('redeem', 'night', cost=0, balance=999)[0], 409)
        self.assertEqual(before['trainings'], self.stats.snapshot()['trainings'])
        self.stats.update_training(first, {'attendees': []})
        corrected = self.stats.snapshot(viewer=self.a)['themes']
        self.assertEqual((corrected['earned'], corrected['spent'], corrected['balance']), (2, 3, 0))
        self.assertEqual(corrected['owned'], ['classic', 'dune'])
        self.stats.update_training(first, {'attendees': [self.a]})
        self.assertEqual(self.stats.snapshot(viewer=self.a)['themes'], wallet)

    def test_member_isolation_and_preferences_survive_restart(self):
        for _ in range(6):
            self.practice()
        guest = self.request('GET', '/api/stats')[1]
        self.assertIsNone(guest['themes'])
        self.assertEqual(self.request('POST', self.url, {'playerId': self.a, 'theme':'dune', 'action':'redeem'})[0], 401)
        self.assertEqual(self.request('POST', self.url, {}, extra={'Cookie':self.cookie, 'Origin':'https://other.test'})[0], 403)
        self.assertEqual(self.change('redeem', 'dune', playerId=self.b)[0], 409)
        self.assertEqual(self.change('redeem', 'dune', playerId=True)[0], 409)
        for action, theme in [('hide', 'classic'), ('redeem', 'classic'), ('show', 'missing'), ('other', 'dune')]:
            self.assertEqual(self.change(action, theme)[0], 400)
        for action in ('default', 'show', 'hide'):
            self.assertEqual(self.change(action, 'night')[0], 403)
        for theme in ('christmas', 'chiikawa'):
            self.assertEqual(self.change('redeem', theme)[0], 200)
        self.assertEqual(self.change('hide', 'christmas')[1]['visible'], ['classic', 'chiikawa'])
        self.assertEqual(self.change('show', 'christmas')[1]['spent'], 6)
        self.change('default', 'christmas')
        self.assertEqual(self.change('hide', 'christmas')[0], 409)
        self.change('default', 'chiikawa')
        wallet = self.change('hide', 'christmas')[1]
        self.assertEqual((wallet['default'], wallet['visible']), ('chiikawa', ['classic','chiikawa']))
        reopened = fixture.API.STATS_MODULE.StatsStore(self.path)
        self.assertEqual(reopened.snapshot(viewer=self.a)['themes'], wallet)
        other = self.request('GET', '/api/stats', auth=False, extra={'Cookie':self.login('乙')})[1]
        self.assertEqual(other['themes']['owned'], ['classic'])
        self.assertEqual(other['themes']['default'], 'classic')
        self.assertNotIn('themes', other['players'][0])
        url = '/api/stats?revision=%s&viewer=%s' % (other['revision'], self.a)
        same = self.request('GET', url, auth=False, extra={'Cookie':self.cookie})[1]
        self.assertTrue(same['unchanged'])
        self.assertEqual(same['themes'], wallet)
        self.assertEqual(self.change('default', 'classic')[1]['default'], 'classic')
        self.stats.delete_player(self.a)
        self.assertEqual(self.stats.snapshot(viewer=self.a)['themes']['owned'], ['classic'])

    def test_concurrent_redemptions_cannot_overspend(self):
        for _ in range(3):
            self.practice()
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda t: self.change('redeem', t), ('dune', 'night')))
        self.assertEqual(sorted(code for code, _ in results), [200, 409])
        wallet = self.stats.snapshot(viewer=self.a)['themes']
        self.assertEqual((wallet['spent'], wallet['balance'], len(wallet['owned'])), (3, 0, 2))

    def test_dream_tide_uses_the_same_wallet_and_default(self):
        self.assertEqual(self.change('default', 'tide')[0], 403)
        for _ in range(3):
            self.practice()
        code, profile = self.change('redeem', 'tide')
        self.assertEqual((code, profile['spent'], profile['balance']), (200, 3, 0))
        self.assertEqual(profile['visible'], ['classic', 'tide'])
        self.assertEqual(self.change('default', 'tide')[1]['default'], 'tide')
        self.assertEqual(self.stats.snapshot(viewer=self.a)['themes']['default'], 'tide')
