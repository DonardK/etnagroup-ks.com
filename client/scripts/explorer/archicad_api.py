"""Tiny client for the Archicad JSON API with the Tapir add-on (default port 19723).

Used by the other archicad_*.py scripts in this folder. Standard library only.

    from archicad_api import AC
    ac = AC()                      # or AC(port=19724)
    stories = ac.tapir("GetStories")
"""
import json
import os
import urllib.request

DEFAULT_PORT = int(os.environ.get("ARCHICAD_PORT", "19723"))


class ArchicadError(RuntimeError):
    pass


class AC:
    def __init__(self, port=DEFAULT_PORT, host="127.0.0.1", timeout=600):
        self.url = f"http://{host}:{port}"
        self.timeout = timeout

    def call(self, command, parameters=None):
        """Call a native Archicad API command (e.g. API.GetProductInfo)."""
        body = {"command": command}
        if parameters is not None:
            body["parameters"] = parameters
        req = urllib.request.Request(
            self.url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(req, timeout=self.timeout) as r:
            data = json.loads(r.read())
        if not data.get("succeeded"):
            raise ArchicadError(f"{command}: {data.get('error')}")
        return data.get("result", {})

    def tapir(self, name, parameters=None):
        """Call a Tapir add-on command by its CamelCase name (e.g. GetStories)."""
        result = self.call(
            "API.ExecuteAddOnCommand",
            {
                "addOnCommandId": {"commandNamespace": "TapirCommand", "commandName": name},
                "addOnCommandParameters": parameters or {},
            },
        )
        res = result.get("addOnCommandResponse", result)
        if isinstance(res, dict) and "error" in res:
            raise ArchicadError(f"{name}: {res['error']}")
        return res


def chunks(seq, n):
    for i in range(0, len(seq), n):
        yield seq[i : i + n]
