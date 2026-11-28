"""Launch with Blender --python tools/blender/start_mcp.py (GUI event loop required)."""
import bpy
import importlib.util
import pathlib
import sys

path = pathlib.Path(__file__).with_name('mcp_addon.py')
spec = importlib.util.spec_from_file_location('jurassic_blender_mcp', path)
addon = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = addon
spec.loader.exec_module(addon)
addon.register()
server = addon.BlenderMCPServer(host='127.0.0.1', port=9876)
server.start()
bpy.types.jurassic_mcp_server = server
print('JURASSIC WHISPERER: Blender MCP ready on 127.0.0.1:9876')
