import http.server
import socketserver
import os
import json
import re
import urllib.parse

PORT = 8000
WORKSPACE_DIR = "/Users/nisakunpornboonnitpattapong/Desktop/ฐานข้อมูลสุขภาพพระสงฆ์"

class CustomHTTPHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        # Always serve files relative to WORKSPACE_DIR
        path = super().translate_path(path)
        rel_path = os.path.relpath(path, os.getcwd())
        full_path = os.path.join(WORKSPACE_DIR, rel_path)
        
        # รองรับปัญหาการแปลงรหัสภาษาไทยบน macOS (NFC vs NFD Unicode Normalization)
        import unicodedata
        if not os.path.exists(full_path):
            nfd_path = unicodedata.normalize('NFD', full_path)
            if os.path.exists(nfd_path):
                return nfd_path
            nfc_path = unicodedata.normalize('NFC', full_path)
            if os.path.exists(nfc_path):
                return nfc_path
                
        return full_path

    def do_POST(self):
        if self.path == '/api/save-database':
            self.handle_save_database()
        elif self.path == '/api/upload-document':
            self.handle_upload_document()
        else:
            self.send_error(404, "API endpoint not found")

    def handle_save_database(self):
        try:
            content_length = int(self.headers.get('Content-Length', 0))
            post_data = self.rfile.read(content_length)
            
            # Parse JSON to verify correctness
            db_json = json.loads(post_data.decode('utf-8'))
            
            # Write to data.json
            output_file = os.path.join(WORKSPACE_DIR, 'data.json')
            with open(output_file, 'w', encoding='utf-8') as f:
                json.dump(db_json, f, ensure_ascii=False, indent=2)
                
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"status": "success", "message": "Database saved successfully"}).encode('utf-8'))
            print("[Server] Database data.json saved successfully.")
        except Exception as e:
            self.send_response(500)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"status": "error", "message": str(e)}).encode('utf-8'))
            print(f"[Server] Error saving database: {e}")

    def handle_upload_document(self):
        try:
            content_type = self.headers.get('Content-Type', '')
            if 'multipart/form-data' not in content_type:
                self.send_response(400)
                self.end_headers()
                self.wfile.write(b"Expected multipart/form-data")
                return

            # Find boundary
            boundary_match = re.search(r'boundary=([^;]+)', content_type)
            if not boundary_match:
                self.send_response(400)
                self.end_headers()
                self.wfile.write(b"Boundary not found in Content-Type")
                return
            
            boundary = boundary_match.group(1).encode('utf-8')
            content_length = int(self.headers.get('Content-Length', 0))
            
            # Read post data
            post_data = self.rfile.read(content_length)
            
            # Split by boundary
            parts = post_data.split(b'--' + boundary)
            
            folder_name = ""
            file_data = None
            filename = ""
            
            for part in parts:
                if b'Content-Disposition' not in part:
                    continue
                
                # Split headers and body of the part
                headers_part, body_part = part.split(b'\r\n\r\n', 1)
                
                # Strip trailing \r\n from the body (which precedes the next boundary)
                if body_part.endswith(b'\r\n'):
                    body_part = body_part[:-2]
                
                hdr_str = headers_part.decode('utf-8', errors='ignore')
                name_match = re.search(r'name="([^"]+)"', hdr_str)
                if not name_match:
                    continue
                    
                field_name = name_match.group(1)
                
                if field_name == 'folder':
                    folder_name = body_part.decode('utf-8', errors='ignore').strip()
                elif field_name == 'file':
                    filename_match = re.search(r'filename="([^"]+)"', hdr_str)
                    if filename_match:
                        filename = filename_match.group(1)
                        # Sanitize filename (remove paths, keep only base name)
                        filename = os.path.basename(filename)
                        # Decode url encoded filename if browser sent it raw
                        filename = urllib.parse.unquote(filename)
                    file_data = body_part

            if not filename or file_data is None:
                self.send_response(400)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps({"status": "error", "message": "Missing file or filename"}).encode('utf-8'))
                return

            # Resolve target directory
            # If folder_name is empty, save to root directory
            target_dir = WORKSPACE_DIR
            if folder_name:
                target_dir = os.path.join(WORKSPACE_DIR, folder_name)
                os.makedirs(target_dir, exist_ok=True)

            target_file_path = os.path.join(target_dir, filename)
            
            # Write file to disk
            with open(target_file_path, 'wb') as f:
                f.write(file_data)
                
            relative_path = f"{folder_name}/{filename}" if folder_name else filename
            
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({
                "status": "success", 
                "message": "File uploaded successfully",
                "file_name": filename,
                "relative_path": relativePath
            }).encode('utf-8'))
            
            print(f"[Server] File uploaded and saved: {target_file_path}")
            
        except Exception as e:
            self.send_response(500)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"status": "error", "message": str(e)}).encode('utf-8'))
            print(f"[Server] Error processing upload: {e}")

if __name__ == '__main__':
    # Allow port reuse to avoid 'Address already in use' errors
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("", PORT), CustomHTTPHandler) as httpd:
        print(f"[Server] Custom HTTP Server running on port {PORT}...")
        print(f"[Server] Workspace directory: {WORKSPACE_DIR}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n[Server] Shutting down.")
            httpd.shutdown()
