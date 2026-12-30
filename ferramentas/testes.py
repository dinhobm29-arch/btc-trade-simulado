"""Verificações do motor. Uso: python3 testes.py"""
import random, unittest
import dados, estrategia as E


def fake(n, seed=1):
    r, p, v = random.Random(seed), 30000.0, []
    for i in range(n):
        c = p * (1 + r.gauss(0.00002, 0.003))
        v.append((1704067200000 + i * dados.M15, p, max(p, c) * 1.001, min(p, c) * 0.999, c, r.uniform(50, 200)))
        p = c
    return v


V = fake(14000)
CFG = {**E.CFG, "nota_min": 60, "gatilhos": ["rompimento", "recuo"], "vender": True}


class T(unittest.TestCase):
    def test_nao_ve_o_futuro(self):
        """Cortar o histórico em qualquer ponto não pode mudar as notas passadas."""
        A = E.analisar(V)
        for corte in random.Random(2).sample(range(9000, 14000), 24):
            B = E.analisar(V[:corte])
            for lado in (1, -1):
                self.assertEqual(E.avaliar(A, corte-1, lado), E.avaliar(B, corte-1, lado))

    def test_operacoes_passadas_nao_mudam(self):
        a = E.simular(E.analisar(V), CFG)["ops"]
        b = E.simular(E.analisar(V[:12000]), CFG)["ops"]
        self.assertGreater(len(b), 10)
        self.assertEqual(a[:len(b)], b)

    def test_saldo_e_risco(self):
        r = E.simular(E.analisar(V), CFG)
        self.assertAlmostEqual(r["saldo"], CFG["capital"] + sum(o["resultado"] for o in r["ops"]), 6)
        for o in r["ops"]:
            self.assertLessEqual(o["risco"], o["saldo"] * 0.0055)
            self.assertLessEqual(o["qtd"] * o["entrada"], (o["saldo"] - o["resultado"]) * 1.0001)
            if o["motivo"] == "stop":
                self.assertLess(o["resultado"], 0)

    def test_bloqueio_impede_entrada(self):
        A = E.analisar(V)
        self.assertEqual(E.simular(A, CFG, bloqueios=[(0, 9e15)])["ops"], [])


if __name__ == "__main__":
    unittest.main()
