import os
import json
import socket
import sys
import urllib.request
import webbrowser
import http.server
import socketserver
import threading
import webview

# Determine if running as a PyInstaller compiled bundle or raw Python
if getattr(sys, 'frozen', False):
    # PyInstaller temporary extraction folder
    bundle_dir = sys._MEIPASS
    # Set working directory to the directory of the executable
    os.chdir(os.path.dirname(sys.executable))
else:
    # Raw Python script folder
    bundle_dir = os.path.dirname(os.path.abspath(__file__))
    os.chdir(bundle_dir)

# Configuration
PORT_START = 8080
HOST = "127.0.0.1"
DATA_DIR = "data"
DATA_FILE = os.path.join(DATA_DIR, "budget_data.json")
PUBLIC_DIR = os.path.join(bundle_dir, "public")
LIB_DIR = os.path.join(PUBLIC_DIR, "lib")

# Default Budget Template
DEFAULT_BUDGET = {
    "revenuTotal": 150000,
    "categories": [
        {
            "id": "logement",
            "nom": "Logement & Loyer",
            "emoji": "🏠",
            "couleur": "#3b82f6",
            "budget": 50000,
            "depenses": [
                {"id": "d1", "description": "Loyer mensuel", "montant": 35000.00, "date": "2026-05-05"}
            ]
        },
        {
            "id": "alimentation",
            "nom": "Alimentation",
            "emoji": "🛒",
            "couleur": "#10b981",
            "budget": 30000,
            "depenses": [
                {"id": "d2", "description": "Restaurant du weekend", "montant": 6400.00, "date": "2026-05-20"},
                {"id": "d3", "description": "Courses Supermarché", "montant": 8400.50, "date": "2026-05-02"}
            ]
        },
        {
            "id": "transports",
            "nom": "Transports",
            "emoji": "🚗",
            "couleur": "#f59e0b",
            "budget": 15000,
            "depenses": [
                {"id": "d4", "description": "Transports communs", "montant": 2450.00, "date": "2026-05-23"},
                {"id": "d5", "description": "Plein d'essence", "montant": 4500.00, "date": "2026-05-08"}
            ]
        },
        {
            "id": "loisirs",
            "nom": "Loisirs & Culture",
            "emoji": "🎬",
            "couleur": "#8b5cf6",
            "budget": 15000,
            "depenses": [
                {"id": "d6", "description": "Cinéma en famille", "montant": 2800.00, "date": "2026-05-11"}
            ]
        },
        {
            "id": "sante",
            "nom": "Santé",
            "emoji": "❤️",
            "couleur": "#f43f5e",
            "budget": 10000,
            "depenses": [
                {"id": "d7", "description": "Pharmacie ordonnance", "montant": 1540.40, "date": "2026-05-17"}
            ]
        },
        {
            "id": "abonnements",
            "nom": "Abonnements",
            "emoji": "📱",
            "couleur": "#ec4899",
            "budget": 5000,
            "depenses": [
                {"id": "d8", "description": "Abonnement Netflix", "montant": 1200.00, "date": "2026-05-14"}
            ]
        }
    ]
}

# Library URLs to download
LIBRARIES = {
    "chart.js": "https://cdn.jsdelivr.net/npm/chart.js@4.4.2/dist/chart.umd.js",
    "xlsx.js": "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
    "html2pdf.js": "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js"
}

def download_libs():
    """Downloads JS libraries for offline functionality if they don't exist."""
    if not os.path.exists(LIB_DIR):
        os.makedirs(LIB_DIR)
        print(f"[*] Répertoire créé : {LIB_DIR}")
    
    for filename, url in LIBRARIES.items():
        file_path = os.path.join(LIB_DIR, filename)
        if not os.path.exists(file_path):
            print(f"[*] Téléchargement de {filename} depuis {url}...")
            try:
                # Add User-Agent header to avoid HTTP 403 Forbidden on some CDNs
                req = urllib.request.Request(
                    url, 
                    headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
                )
                with urllib.request.urlopen(req, timeout=15) as response:
                    with open(file_path, "wb") as f:
                        f.write(response.read())
                print(f"[+] {filename} téléchargé avec succès.")
            except Exception as e:
                print(f"[!] Erreur de téléchargement pour {filename} : {e}")
                print("[!] L'application utilisera le mode CDN en ligne par défaut.")

def init_data():
    """Initializes the budget data file if it does not exist."""
    if not os.path.exists(DATA_DIR):
        os.makedirs(DATA_DIR)
        print(f"[*] Répertoire créé : {DATA_DIR}")
    
    if not os.path.exists(DATA_FILE):
        with open(DATA_FILE, "w", encoding="utf-8") as f:
            json.dump(DEFAULT_BUDGET, f, indent=4, ensure_ascii=False)
        print(f"[+] Initialisation des données par défaut dans {DATA_FILE}")

def get_free_port(start_port):
    """Finds an open port starting from start_port."""
    port = start_port
    while True:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind((HOST, port))
                return port
            except socket.error:
                port += 1
                if port > start_port + 100:
                    raise RuntimeError("Impossible de trouver un port libre.")

class BudgetHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        # Handle API calls via base translation
        if path.startswith('/api/'):
            return super().translate_path(path)
        
        # Strip query parameters and hash fragments
        url_path = path.split('?', 1)[0].split('#', 1)[0]
        if url_path == '/':
            url_path = '/index.html'
        
        # Clean leading slash to avoid os.path.join treating it as root
        if url_path.startswith('/'):
            url_path = url_path[1:]
            
        # Map URL path directly to absolute PUBLIC_DIR
        resolved_path = os.path.join(PUBLIC_DIR, url_path)
        return os.path.abspath(resolved_path)

    def do_GET(self):
        url_path = self.path.split('?', 1)[0]
        if url_path == "/api/budget":
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.send_header("Pragma", "no-cache")
            self.send_header("Expires", "0")
            self.end_headers()
            try:
                with open(DATA_FILE, "r", encoding="utf-8") as f:
                    data = f.read()
                self.wfile.write(data.encode("utf-8"))
            except Exception as e:
                err = json.dumps({"error": str(e)})
                self.wfile.write(err.encode("utf-8"))
        else:
            super().do_GET()

    def do_POST(self):
        url_path = self.path.split('?', 1)[0]
        if url_path == "/api/budget":
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            
            try:
                # Validate JSON structure before saving
                budget_data = json.loads(post_data.decode("utf-8"))
                with open(DATA_FILE, "w", encoding="utf-8") as f:
                    json.dump(budget_data, f, indent=4, ensure_ascii=False)
                
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"status": "success"}).encode("utf-8"))
                print("[+] Données budgétaires sauvegardées.")
            except Exception as e:
                self.send_response(500)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"status": "error", "message": str(e)}).encode("utf-8"))
                print(f"[!] Erreur de sauvegarde : {e}")

        elif url_path == "/api/reset":
            try:
                with open(DATA_FILE, "w", encoding="utf-8") as f:
                    json.dump(DEFAULT_BUDGET, f, indent=4, ensure_ascii=False)
                
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"status": "success"}).encode("utf-8"))
                print("[+] Données budgétaires réinitialisées.")
            except Exception as e:
                self.send_response(500)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"status": "error", "message": str(e)}).encode("utf-8"))
                print(f"[!] Erreur de réinitialisation : {e}")
        else:
            self.send_response(404)
            self.end_headers()

def main():
    print("=" * 60)
    print("             FINANCIA - APPLICATION DE BUREAU")
    print("=" * 60)
    
    # Ensure directories, default data, and offline dependencies exist
    init_data()
    download_libs()
    
    port = get_free_port(PORT_START)
    url = f"http://{HOST}:{port}"
    
    # Configure server
    handler = BudgetHTTPRequestHandler
    
    # Start the HTTP server in a background thread
    try:
        httpd = socketserver.TCPServer((HOST, port), handler)
        server_thread = threading.Thread(target=httpd.serve_forever)
        server_thread.daemon = True
        server_thread.start()
        print(f"[+] Serveur actif en arrière-plan sur {url}")
    except Exception as e:
        print(f"[!] Impossible de démarrer le serveur local : {e}")
        sys.exit(1)
        
    # Open app in a native standalone window
    try:
        print("[*] Ouverture de la fenêtre native...")
        webview.create_window(
            title="Financia - Suivi de dépenses intelligent",
            url=url,
            width=1280,
            height=850,
            resizable=True,
            min_size=(1000, 700)
        )
        webview.start()
        print("[+] Application fermée proprement.")
    except Exception as e:
        print(f"[!] Échec de l'affichage natif ({e}). Repli sur le navigateur...")
        # Fallback to web browser if webview loop fails
        webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n[*] Serveur arrêté.")
            sys.exit(0)

if __name__ == "__main__":
    main()
