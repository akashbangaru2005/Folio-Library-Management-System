"""Integration test for a local demo database. Creates test members and records."""
import requests
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

url = 'http://127.0.0.1:8080/'
suffix = uuid4().hex[:8]

def login(name):
    s = requests.Session()
    s.trust_env = False
    token = s.get(url+'session').json()['token']
    assert s.post(url+'login', data=dict(username=name,password='Folio@2026'),
                  headers={'X-CSRF-TOKEN':token}).status_code == 204
    s.headers['X-CSRF-TOKEN'] = s.get(url+'session').json()['token']
    return s

admin,student,desk,other = map(login,['admin','student','librarian','librarian'])
def data(s):
    return s.get(url+'library').json()
def issue(s,name):
    return s.post(url+'desk/issue',data=dict(username=name,book=book)).status_code
def collect():
    return desk.post(url+'desk/collect',data=dict(loan=loan)).status_code

assert admin.post(url+'admin/books',data=dict(title=suffix,author='Test',category='Test',copies=1)).ok
assert admin.post(url+'admin/members',data=dict(name='Test',username=suffix,password='TestPass123',kind='STUDENT')).ok
book = data(admin)['books'][0]['ID']
assert not data(student)['members']
assert issue(student,'student')==403
assert issue(admin,'student')==403
assert issue(desk,'student')==200
assert issue(desk,'student')==409
loan=data(student)['loans'][0]['ID']
assert collect()==200 and collect()==409
with ThreadPoolExecutor(2) as pool:
    assert sorted(pool.map(issue,[desk,other],['student',suffix]))==[200,409]
assert data(desk)['books'][0]['AVAILABLE']==0
loan=data(desk)['loans'][0]['ID']
assert collect()==200
assert data(desk)['books'][0]['AVAILABLE']==1
print('PASS: login, permissions, registration, circulation, duplicate prevention, last-copy race')
