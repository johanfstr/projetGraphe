import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

serveur = ThreadingHTTPServer(("localhost", 8000), SimpleHTTPRequestHandler)
webbrowser.open("http://localhost:8000")
serveur.serve_forever()
