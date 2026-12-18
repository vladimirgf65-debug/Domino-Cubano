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

    def test_exact_initial_hidden_deal_count(self):
        import math
        p=new_position([(9,9),(8,8),(7,7),(6,6),(5,5),(4,4),(3,3),(2,2),(1,1),(0,0)])
        expected=math.factorial(45)//(math.factorial(10)**3*math.factorial(15))
        self.assertEqual(p.count_hidden_deals(),expected)

    def test_response_distribution_counts_every_compatible_deal(self):
        p=new_position([(9,9),(8,8),(7,7),(6,6),(5,5),(4,4),(3,3),(2,2),(1,1),(0,0)])
        p.left=9; p.right=6
        dist=p._response_distribution((9,6))
        self.assertEqual(sum(dist),p.count_hidden_deals())
        self.assertEqual(len(dist),8)

    def test_recommendation_probabilities_sum_with_blocked(self):
        p=new_position([(9,9),(8,8),(7,7),(6,6),(5,5),(4,4),(3,3),(2,2),(1,1),(0,0)])
        p.left=9; p.right=6
        result=p.recommend()
        self.assertTrue(result["candidates"])
        best=result["move"]
        first=sum(best["prob_first_responder_by_player"].values())
        self.assertAlmostEqual(first+best["prob_blocked"],1.0,places=6)
        self.assertEqual(best["compatible_deals"],p.count_hidden_deals())

    def test_uniform_sampler_respects_pass_constraints_and_seed(self):
        p=new_position([(9,9),(8,8),(7,7),(6,6),(5,5),(4,4),(3,3),(2,2),(1,1),(0,0)])
        p.left=9; p.right=6; p.record_pass(1)
        first=p.sample_hidden_deal(seed=1234)
        second=p.sample_hidden_deal(seed=1234)
        self.assertEqual(first,second)
        self.assertEqual([len(first[x]) for x in (1,2,3)],[10,10,10])
        self.assertEqual(len(first[4]),15)
        self.assertTrue(all(t not in p.forbidden[1] for t in first[1]))

import unittest
from domino_cubano import tile_id
from search import solve_complete_deal


class ExactSearchTests(unittest.TestCase):
    def test_immediate_out_is_exact_team_win(self):
        hands = [
            [tile_id(9, 1)],
            [tile_id(2, 2)],
            [tile_id(3, 3)],
            [tile_id(4, 4)],
        ]
        result = solve_complete_deal(hands, 9, 5, turn=0)
        self.assertEqual(result["value"], 1)
        self.assertTrue(result["exact"])
        self.assertEqual(result["best_moves"][0]["display"], "1-9")

    def test_block_counts_team_pips(self):
        hands = [
            [tile_id(0, 0)],
            [tile_id(1, 1)],
            [tile_id(2, 2)],
            [tile_id(3, 3)],
        ]
        result = solve_complete_deal(hands, 9, 8, turn=0)
        self.assertEqual(result["value"], 1)
        self.assertEqual(result["best_moves"], [])

    def test_all_legal_root_choices_are_returned(self):
        hands = [
            [tile_id(9, 1), tile_id(9, 2)],
            [tile_id(1, 1)],
            [tile_id(2, 2)],
            [tile_id(3, 3)],
        ]
        result = solve_complete_deal(hands, 9, 8, turn=0)
        self.assertEqual({m["tile"] for m in result["candidates"]},
                         {tile_id(9, 1), tile_id(9, 2)})

    def test_rejects_duplicate_tiles(self):
        hands = [[tile_id(1, 1)], [tile_id(1, 1)], [], []]
        with self.assertRaises(ValueError):
            solve_complete_deal(hands, 9, 8)




class MonteCarloTests(unittest.TestCase):
    def make_position(self):
        p=new_position([(9,9),(9,7),(8,4),(6,2),(5,5),(4,1),(3,0),(2,2),(1,0),(0,0)])
        p.left=9
        p.right=6
        return p

    def test_batch_sampler_is_reproducible_and_complete(self):
        p=self.make_position()
        first=p.sample_hidden_deals(3,seed=2026)
        second=p.sample_hidden_deals(3,seed=2026)
        self.assertEqual(first,second)
        for deal in first:
            self.assertEqual([len(deal[x]) for x in (1,2,3)],[10,10,10])
            self.assertEqual(len(deal[4]),15)
            self.assertEqual(len(set.union(*deal.values())),45)

    def test_monte_carlo_scores_every_legal_move(self):
        p=self.make_position()
        result=p.recommend_monte_carlo(simulations=6,seed=77)
        self.assertEqual(len(result["candidates"]),len(p.legal_moves()))
        self.assertEqual(result["simulations"],6)
        for item in result["candidates"]:
            self.assertAlmostEqual(item["win_rate"]+item["draw_rate"]+item["loss_rate"],1.0)
            self.assertGreaterEqual(item["expected_team_value"],-1.0)
            self.assertLessEqual(item["expected_team_value"],1.0)

    def test_monte_carlo_requires_user_turn(self):
        p=self.make_position()
        p.turn=1
        with self.assertRaises(ValueError):
            p.recommend_monte_carlo(simulations=1,seed=1)

    def test_rival_simulation_uses_competent_pip_shedding_policy(self):
        from domino_cubano import Move
        hand={tile_id(1,9),tile_id(1,1)}
        moves=[
            Move(tile_id(1,9),"L",9,9),
            Move(tile_id(1,1),"L",1,9),
        ]
        for player in (1,3):
            chosen=__import__("domino_cubano").Position._rollout_choose(
                hand,moves,player,__import__("random").Random(1)
            )
            self.assertEqual(chosen.tile,tile_id(1,9))


if __name__ == "__main__":
    unittest.main()
