"""Quick entry, backwards compatibility and participant validation."""
import test_stats_api as fixtures
import unittest


class SidelineTest(unittest.TestCase):
    setUp = fixtures.StatsAPITest.setUp
    start = fixtures.StatsAPITest.start
    tearDown = fixtures.StatsAPITest.tearDown
    exchange = fixtures.StatsAPITest.exchange
    request = fixtures.StatsAPITest.request
    player = fixtures.StatsAPITest.player
    game = fixtures.StatsAPITest.game
    event = fixtures.StatsAPITest.event

    def test_quick_formal_and_legacy(self):
        a,b,c,d = [self.player('队员'+str(i),i) for i in range(4)]
        lines = {'offense':[a,b], 'defense':[c], 'third':[c,a]}
        guest = {'name':'嘉宾','lines':['third']}
        g = self.request('POST','/api/stats/games',{'name':'友谊赛','lines':lines,'newGuests':[guest]})[1]['game']
        guest_id = g['guests'][0]['id']
        self.assertEqual(g['lines']['third'],[guest_id,a,c])
        game = g['id']
        base = '/api/stats/games/'+game
        self.assertEqual(self.request('PUT',base,{'lines':{'offense':[], 'defense':[]}})[0],409)
        legacy = [self.event(game,'pass',a,b)['event'], self.event(game,'turnover',a,b)['event']]
        point = self.event(game,'point',None,quick=True,expectedTail=2,line=[a,b,c,guest_id],pool='a',start='defense')['event']
        self.assertEqual((point['start'],point['pool']),('defense','a'))
        quick = {'quick':True,'expectedPoint':point,'expectedTail':3}
        self.event(game,'defense',d,expect=400,**quick)
        self.event(game,'turnover',a,expect=400,fault='both',**quick)
        self.event(game,'turnover',None,b,fault='receiver',**quick)
        self.event(game,'turnover',a,b,fault='both',expect=409,**quick)
        quick['expectedTail'] += 1
        t = self.event(game,'turnover',a,b,fault='both',**quick)['event']
        self.assertEqual(t['fault'],'both')
        quick['expectedTail'] += 1
        self.event(game,'goal',a,b,secondary=d,expect=400,**quick)
        self.event(game,'goal',a,b,secondary=a,expect=400,**quick)
        score = self.event(game,'goal',a,b,secondary=guest_id,**quick)['event']
        self.assertEqual(score['secondary'], guest_id)
        self.event(game,'defense',c,expect=409,**{**quick,'expectedTail':6})
        self.assertEqual(self.request('PUT',base+'/points/3',dict(line=[a,b,c],expected=point,start='offense'))[0],409)
        edit = {'expectedPoint':point,'expected':score,'from':a,'to':b,'secondary':c}
        edited = self.request('PUT',base+'/events/6',edit)[1]['event']
        self.assertEqual(edited['secondary'],c)
        self.assertEqual(self.request('PUT',base+'/events/6',edit)[0],409)
        self.assertEqual(self.request('PUT',base+'/events/5',{'expectedPoint':point,'expected':t,'from':a,'fault':'thrower'})[0],200)
        restarted = fixtures.API.STATS_MODULE.StatsStore(self.path).snapshot()['games'][0]
        self.assertEqual(restarted['events'][:2],legacy)
        self.assertEqual(restarted['events'][-1],edited)
        self.assertEqual(restarted['events'][4]['fault'],'thrower')
        self.assertEqual(restarted['lines'],g['lines'])
        self.assertEqual(self.request('DELETE',base+'/events')[1]['removed'],edited)
        self.event(game,'goal',None,b,**quick)

    def test_optional_third_line_is_scoped_to_one_match(self):
        a = self.player('队员甲', 1)
        ab = {'offense':[a], 'defense':[]}
        abc = dict(ab, third=[a])
        game = self.request('POST', '/api/stats/games', {'name':'普通场', 'lines':ab})[1]['game']
        self.assertEqual(game['lines'], ab)
        gid = game['id']
        url = '/api/stats/games/' + gid
        self.assertEqual(self.request('PUT', url, {'lines':abc, 'expectedLines':ab})[1]['game']['lines'], abc)
        point = self.event(gid, 'point', None, line=[a], start='offense', pool='c')['event']
        other = self.request('POST', '/api/stats/games', {'name':'下一场'})[1]['game']
        self.assertEqual(other['lines'], {'offense':[], 'defense':[]})
        self.assertEqual(self.request('PUT', url, {'lines':ab, 'expectedLines':abc})[0], 409)
        remove = {'lines':ab, 'removeThird':True}
        self.assertEqual(self.request('PUT', url, remove)[0], 409)
        self.assertEqual(self.request('PUT', url, dict(remove, expectedLines=ab))[0], 409)
        updated = self.request('PUT', url, dict(remove, expectedLines=abc))[1]['game']
        self.assertEqual(updated['lines'], ab)
        self.assertEqual(updated['events'], [point])
        self.event(gid, 'point', None, line=[a], start='offense', pool='c', expect=400)
        saved = self.request('PUT', url+'/points/1', {'expected':point, 'line':[a], 'start':'defense'})[1]
        self.assertEqual(saved['event']['pool'], 'c')

    def test_scrimmage_sides_and_third_line(self):
        a,b,c,d = [self.player('队员'+str(i),i) for i in range(4)]
        tid = self.request('POST','/api/stats/trainings',{'name':'训练'})[1]['training']['id']
        gid = self.request('POST','/api/stats/games',{'name':'对抗','trainingId':tid})[1]['game']['id']
        sides = dict(a=[a,b],b=[c,d],offense='b')
        self.event(gid,'point',None,sides=sides,pool='a',expect=400)
        point = self.event(gid,'point',None,sides=sides,quick=True,expectedTail=0)['event']
        q = dict(quick=True,expectedTail=1,expectedPoint=point)
        self.event(gid,'turnover',a,d,fault='both',expect=400,**q)
        self.event(gid,'goal',a,b,secondary=c,expect=400,**q)
        self.assertEqual(self.event(gid,'turnover',None,d,fault='receiver',**q)['event']['side'],'b')
        q['expectedTail'] += 1
        goal = self.event(gid,'goal',a,b,secondary=b,**q)['event']
        self.assertEqual((goal['side'],goal['secondary']),('a',b))
        code,_ = self.request('PUT',f'/api/stats/games/{gid}/events/3',{'expected':goal,'expectedPoint':point,'from':a,'to':b,'secondary':d})
        self.assertEqual(code,400)
        game = self.game()
        self.event(game,'point',None,start='offense',line=[a],pool='c',expect=400)
        base = '/api/stats/games/'+game
        empty = {'offense':[], 'defense':[], 'third':[]}
        self.assertEqual(self.request('PUT',base,{'lines':empty})[1]['game']['lines'],empty)
