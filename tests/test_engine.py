import unittest
from domino_cubano import ALL_TILES,tile_id,tile_from_id,new_position

class EngineTests(unittest.TestCase):
    def test_55_tiles(self):
        self.assertEqual(len(ALL_TILES),55)
        self.assertEqual(tile_id(9,2),tile_id(2,9))
        self.assertEqual(tile_from_id(tile_id(9,2)),(2,9))
    def test_opening(self):
        p=new_position([(9,9),(8,3),(0,0)])
        self.assertEqual(len(p.legal_moves()),3)
    def test_legal_end(self):
        p=new_position([(9,4),(2,2),(1,7)]); p.left=9; p.right=6
        self.assertEqual([m.tile for m in p.legal_moves()],[tile_id(4,9)])
    def test_pass_requires_no_move(self):
        p=new_position([(9,4)]); p.left=9; p.right=6
        with self.assertRaises(ValueError): p.record_pass(0)
    def test_pass_forbids_both_suits(self):
        p=new_position([(0,0)]); p.left=9; p.right=6; p.record_pass(1)
        self.assertIn(tile_id(9,2),p.forbidden[1])
        self.assertIn(tile_id(6,4),p.forbidden[1])
    def test_hidden_pool_is_45(self):
        p=new_position([(9,9),(8,8),(7,7),(6,6),(5,5),(4,4),(3,3),(2,2),(1,1),(0,0)])
        self.assertEqual(len(p.unknown_tiles()),45)
        self.assertEqual(sum(p.remaining_counts()[1:])+15,45)
    def test_sample_deal(self):
        p=new_position([(9,9),(8,8),(7,7),(6,6),(5,5),(4,4),(3,3),(2,2),(1,1),(0,0)])
        d=p.sample_hidden_deal(seed=7)
        self.assertEqual([len(d[x]) for x in (1,2,3)],[10,10,10])
        self.assertEqual(len(d[4]),15)
        self.assertEqual(len(set.union(*d.values())),45)
    def test_impossible_passes(self):
        p=new_position([(9,9),(8,8),(7,7),(6,6),(5,5),(4,4),(3,3),(2,2),(1,1),(0,0)])
        p.forbidden[1]=set(p.unknown_tiles())
        with self.assertRaises(ValueError): p.sample_hidden_deal(seed=1)

if __name__=="__main__": unittest.main()
