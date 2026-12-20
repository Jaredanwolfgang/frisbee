import unittest
import test_stats_api as fixture


class ReactionTest(unittest.TestCase):
    setUp = fixture.StatsAPITest.setUp
    start = fixture.StatsAPITest.start
    tearDown = fixture.StatsAPITest.tearDown
    exchange = fixture.StatsAPITest.exchange
    request = fixture.StatsAPITest.request
    player = fixture.StatsAPITest.player
    login = fixture.StatsAPITest.login

    def setup_team(self):
        self.people = [self.player(name, i) for i, name in enumerate('甲乙丙', 1)]
        self.cookies = [self.login(name) for name in '甲乙丙']
        self.t = self.request('POST', '/api/stats/trainings', {'name':'训练','heldOn':'2026-10-30'})[1]['training']['id']
        self.training = '/api/stats/trainings/'+self.t+'/discussion'

    def member(self, who, method, path, body=None):
        return self.request(method, path, body, auth=False, extra={'Cookie': self.cookies[who]})

    def react(self, who, path, kind, audience=None, **extra):
        return self.member(who, 'PUT', path+'/reaction',
                           {'expectedPlayer':self.people[who], 'expectedAudience':audience, 'reaction':kind, **extra})

    def read(self, who=0):
        return self.member(who, 'GET', '/api/stats')[1]['trainings'][0]['comments']

    def test_single_choice_retry_switch_remove_and_no_unread(self):
        self.setup_team()
        saved = self.member(0,'POST',self.training,{'text':'测试'})[1]
        target = self.training+'/'+str(saved['commentId'])
        self.assertEqual(self.react(0,target,'agree')[0],403)
        self.assertEqual(self.request('PUT',target+'/reaction',{'reaction':'agree'})[0],401)
        self.assertEqual(self.react(1,target,'unknown')[0],400)
        self.assertEqual(self.react(1,target,'seen',expectedPlayer=self.people[2])[0],409)
        code, first = self.react(1,target,'seen')
        self.assertEqual(code,200,first)
        self.assertGreater(first['revision'],saved['revision'])
        self.assertEqual(self.react(1,target,'seen')[1],first)
        self.assertEqual(self.react(2,target,'seen')[0],200)
        self.assertEqual(self.read()[0]['reactions'],{'seen':2})
        self.assertCountEqual(self.read()[0]['reactionPlayers']['seen'],self.people[1:])
        for kind in ('agree','question','teamwork','cheer'):
            self.assertEqual(self.react(1,target,kind)[0],200)
            self.assertEqual(self.read(1)[0]['myReaction'],kind)
            self.assertEqual(self.read()[0]['reactions'],{'seen':1,kind:1})
        self.assertNotIn('myReaction',self.read()[0])
        guest = self.request('GET','/api/stats',auth=False)[1]['trainings'][0]['comments'][0]
        self.assertNotIn('myReaction',guest)
        self.assertNotIn('reactionPlayers',guest)
        self.assertEqual(guest['at'],saved['comments'][0]['at'])
        self.assertEqual(self.member(0,'GET','/api/stats')[1]['notifications']['unread'],0)
        for player in (1,2):
            self.assertEqual(self.react(player,target,None)[0],200)
        self.assertEqual(self.read(),saved['comments'])

    def test_private_replies_and_deleted_comments_in_each_context(self):
        self.setup_team()
        paths=[self.training]
        for options in ({},{'trainingId':self.t}):
            gid=self.request('POST','/api/stats/games',{'name':'比赛',**options})[1]['game']['id']
            paths.append('/api/stats/games/'+gid+'/discussion')
        for path in paths:
            with self.subTest(path=path):
                root=self.member(0,'POST',path,{'text':'原文'})[1]['commentId']
                draft={'text':'@乙 分享','mentions':[{'player':self.people[1],'start':0,'end':2}], 'private':True,'parentId':root}
                private=self.member(0,'POST',path,draft)[1]
                suffix='/'+str(private['commentId'])
                target=path+suffix
                audience=private['comments'][-1]['privateAudience']
                self.assertEqual(self.react(2,target,'agree',audience)[0],404)
                self.assertEqual(self.react(1,target,'agree')[0],409)
                self.assertEqual(self.react(1,paths[(paths.index(path)+1)%3]+suffix,'agree',audience)[0],404)
                self.assertEqual(self.react(1,target,'agree',audience)[0],200)
                self.assertNotIn('reactions',self.member(2,'POST',path,{'text':'公开'})[1]['comments'][0])
                changed=self.member(0,'PUT',target,{**draft,'private':False,'expectedAudience':audience})[1]
                published=next(c for c in changed['comments'] if c['id']==private['commentId'])
                self.assertNotIn('reactions',published)
                self.assertNotIn('reactionPlayers',published)
                self.assertEqual(self.react(1,target,'seen',audience)[0],409)
                self.assertEqual(self.react(1,target,'seen')[0],200)
                self.assertEqual(self.member(0,'DELETE',target)[0],200)
                self.assertEqual(self.react(1,target,'seen')[0],404)
