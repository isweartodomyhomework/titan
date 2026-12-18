#!/usr/bin/env python3
"""weapon-config-pull.py against a fake GitHub (no network, no gh). Linux: it needs a named pipe.

    python3 game/server/weapon_config_pull_test.py
"""
import contextlib, hashlib, importlib.util, io, json, os, stat, sys, tempfile, unittest, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import plugin_github as github  # noqa: E402

spec = importlib.util.spec_from_file_location("weapon_config_pull", os.path.join(HERE, "weapon-config-pull.py"))
wcp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(wcp)
REAL = os.path.join(HERE, "..", "tf", "addons", "sourcemod", "configs", "x1000.default.txt")
BASE = f"https://github.com/titantf/{wcp.REPO}/releases/download"


def config(stat_value="10", blocks=120):
    body = "".join(f'\t"{i}"\n\t{{\n\t\t"damage bonus"\t"{stat_value}"\t// x1000\n\t}}\n' for i in range(blocks))
    return f'"{wcp.ROOT}"\n{{\n\t"40"\n\t{{\n\t}}\n{body}}}\n'.encode()


def make_zip(data):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("addons/sourcemod/plugins/tf2x1000.smx", b"smx")
        z.writestr(wcp.CONFIG, data)
    return b.getvalue()


class Test(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="wcp-test-")
        self.cfg = os.path.join(self.tmp, "x1000.default.txt")
        with open(self.cfg, "wb") as f:
            f.write(config("5"))
        os.chmod(self.cfg, 0o640)
        self.fifo = os.path.join(self.tmp, "console.fifo")
        os.mkfifo(self.fifo, 0o600)
        self.reader = os.open(self.fifo, os.O_RDONLY | os.O_NONBLOCK)
        self.settings = os.path.join(self.tmp, "settings")
        self.set("updates on\nmode safe\ndelay 0\nconsole " + self.fifo + "\n")
        gh = os.path.join(self.tmp, "gh")
        open(gh, "w").close()
        os.chmod(gh, 0o755)
        self.patches = [(github, "GH", gh), (github, "get", self.get), (github, "attested", self.attested)]
        self.saved = [(o, n, getattr(o, n)) for o, n, _ in self.patches]
        for o, n, v in self.patches:
            setattr(o, n, v)
        self.files, self.fetched, self.bad_attestation = {}, [], False
        self.publish("v1.0.0.1", config("10"))

    def tearDown(self):
        for o, n, v in self.saved:
            setattr(o, n, v)
        os.close(self.reader)
        for d, dirs, files in os.walk(self.tmp, topdown=False):
            for n in files:
                os.remove(os.path.join(d, n))
            for n in dirs:
                os.rmdir(os.path.join(d, n))
        os.rmdir(self.tmp)

    def set(self, text):
        with open(self.settings, "w") as f:
            f.write(text)

    def publish(self, tag, data, zip_sha=None):
        z = make_zip(data)
        m = {"schema": 1, "repo": f"titantf/{wcp.REPO}", "tag": tag, "extras": [
            {"asset": "x1000-safe.zip", "size": len(z), "sha256": zip_sha or hashlib.sha256(z).hexdigest()}]}
        self.files = {f"{BASE}/plugins-stable/manifest.json": json.dumps(m).encode(),
                      f"{BASE}/{tag}/x1000-safe.zip": z, f"{BASE}/{tag}/manifest.sigstore.json": b"{}"}

    def get(self, url, limit, timeout):
        self.fetched.append(url)
        return self.files[url]

    def attested(self, repo, raw, bundle):
        self.assertEqual(repo, "Weapon-Multipliers")
        if self.bad_attestation:
            raise ValueError("attestation refused: wrong buildSignerURI")

    def run_pull(self, *extra):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = wcp.main(["--config", self.cfg, "--settings", self.settings,
                             "--state-dir", os.path.join(self.tmp, "state"), *extra])
        return code, out.getvalue()

    def chat(self):
        try:
            return os.read(self.reader, 4096).decode()
        except BlockingIOError:
            return ""

    def current(self):
        return open(self.cfg, "rb").read()

    def test_warns_then_installs(self):
        code, out = self.run_pull()
        self.assertEqual(code, 0, out)
        self.assertEqual(self.current(), config("10"))
        said = self.chat()
        self.assertTrue(said.startswith("sm_say Weapon stats update v1.0.0.1 ") and said.endswith("map change.\n"), said)
        self.assertEqual(stat.S_IMODE(os.stat(self.cfg).st_mode), 0o640)
        state = json.load(open(os.path.join(self.tmp, "state", "installed.json")))
        self.assertEqual(state["tag"], "v1.0.0.1")
        self.assertEqual(open(state["replaced"], "rb").read(), config("5"))
        code, out = self.run_pull()
        self.assertEqual((code, self.chat()), (0, ""))
        self.assertIn("is installed", out)

    def test_no_server_no_install(self):
        os.close(self.reader)
        self.reader = os.open(os.devnull, os.O_RDONLY)
        code, out = self.run_pull()
        self.assertEqual(code, 1, out)
        self.assertEqual(self.current(), config("5"))

    def test_bad_zip_sha256(self):
        self.publish("v1.0.0.2", config("10"), zip_sha="0" * 64)
        code, out = self.run_pull()
        self.assertEqual((code, self.current(), self.chat()), (1, config("5"), ""), out)

    def test_attestation_refused(self):
        self.bad_attestation = True
        code, out = self.run_pull()
        self.assertEqual((code, self.current(), self.chat()), (1, config("5"), ""), out)
        self.assertFalse([u for u in self.fetched if u.endswith(".zip")], "nothing is downloaded before the attestation")

    def test_value_too_long(self):
        self.publish("v1.0.0.2", config("12345678"))
        code, out = self.run_pull()
        self.assertEqual((code, self.current()), (1, config("5")), out)
        self.assertIn("longer than 7", out)

    def test_broken_configs(self):
        for bad in (config()[:-3], config(blocks=10), config().replace(wcp.ROOT.encode(), b"tf2x10_base_items"),
                    b'"tf2x1000_base_items"\n{\n\t"1"\n\t{\n\t\t"damage bonus"\n\t}\n}\n'):
            with self.assertRaises(ValueError):
                wcp.check_config(bad)

    def test_real_config(self):
        self.assertGreater(wcp.check_config(open(REAL, "rb").read()), 400)

    def test_updates_off(self):
        self.set("updates off\n")
        self.assertEqual(self.run_pull()[0], 0)
        self.assertEqual((self.fetched, self.current()), ([], config("5")))

    def test_unknown_setting(self):
        self.set("updates on\nmode extra\n")
        self.assertEqual(self.run_pull()[0], 1)
        self.assertEqual(self.current(), config("5"))

    def test_delay(self):
        self.set(f"updates on\ndelay 10\nconsole {self.fifo}\n")
        code, out = self.run_pull()
        self.assertEqual((code, self.current()), (0, config("5")), out)
        self.assertIn("waits", out)

    def test_rollback_holds_release(self):
        self.run_pull()
        self.chat()
        code, out = self.run_pull("--rollback")
        self.assertEqual((code, self.current()), (0, config("5")), out)
        code, out = self.run_pull()
        self.assertEqual((code, self.current(), self.chat()), (0, config("5"), ""), out)
        self.assertIn("held", out)
        self.publish("v1.0.0.2", config("20"))
        self.assertEqual(self.run_pull()[0], 0)
        self.assertEqual(self.current(), config("20"))

    def test_overwritten_file_is_put_back(self):
        self.run_pull()
        self.chat()
        with open(self.cfg, "wb") as f:  # setup.sh or a hand edit
            f.write(config("5"))
        code, out = self.run_pull()
        self.assertEqual((code, self.current()), (0, config("10")), out)
        self.assertIn("v1.0.0.1", self.chat())

    def test_dry_run(self):
        code, out = self.run_pull("--dry-run")
        self.assertEqual((code, self.current(), self.chat()), (0, config("5"), ""), out)
        self.assertIn("would install", out)


if __name__ == "__main__":
    unittest.main()
