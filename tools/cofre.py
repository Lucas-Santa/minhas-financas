"""Abre e fecha o data.enc do site (mesmo formato do navegador).

  python3 tools/cofre.py abrir  data.enc  saida.json   --senha ARQUIVO
  python3 tools/cofre.py fechar entrada.json data.enc  --senha ARQUIVO   (reaproveita o sal do data.enc existente)

Para incluir lançamentos novos sem apagar edições feitas no site, dê a cada item novo
um "_u" (milissegundos desde 1970) e não mexa nos existentes.
"""
import base64, datetime, json, os, sys, zlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes

ITER = 600000
b64e = lambda x: base64.b64encode(x).decode()

def key_for(password, salt, it=ITER):
    return PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=it).derive(password.encode())

def abrir(box, password):
    key = key_for(password, base64.b64decode(box['salt']), box.get('iter', ITER))
    raw = AESGCM(key).decrypt(base64.b64decode(box['iv']), base64.b64decode(box['ct']), None)
    if box.get('z') == 'deflate-raw':
        raw = zlib.decompress(raw, -15)
    return json.loads(raw)

def fechar(obj, password, salt):
    key = key_for(password, salt)
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    plain = c.compress(json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode()) + c.flush()
    iv = os.urandom(12)
    now = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
    return {'v': 2, 'z': 'deflate-raw', 'kdf': 'PBKDF2-SHA256', 'iter': ITER, 'salt': b64e(salt), 'iv': b64e(iv),
            'ct': b64e(AESGCM(key).encrypt(iv, plain, None)), 'updatedAt': now}

if __name__ == '__main__':
    args = sys.argv[1:]
    password = open(args[args.index('--senha') + 1]).read().strip()
    cmd, src, dst = args[0], args[1], args[2]
    if cmd == 'abrir':
        json.dump(abrir(json.load(open(src)), password), open(dst, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    elif cmd == 'fechar':
        obj = json.load(open(src, encoding='utf-8'))
        for k in ('touched', 'remoteUpdatedAt', 'demo', 'updatedAt', 'sv'):
            obj.pop(k, None)
        salt = base64.b64decode(json.load(open(dst))['salt']) if os.path.exists(dst) else os.urandom(16)
        json.dump(fechar(obj, password, salt), open(dst, 'w'))
    print('ok')
