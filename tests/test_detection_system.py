"""
Integration tests for Phase 3 Mouse-Click & Behavioral Bot Detection System.
Verifies:
1. Admin enable/disable detection toggle persistence and authorization.
2. Automated extension / script mouse-click pattern detects & bans traveler account.
3. Genuine human mouse movement + click + typing pattern is allowed (no false positive).
4. Banned account cannot log in or create bookings; Admin can unban to restore direct access.
5. Disabling detection prevents automated auto-banning while existing banned users stay banned.
"""

from database.db import unban_user_account, set_detection_enabled, get_user_by_username


def _bot_click_batch():
    """Simulate synthetic zero-approach, origin/teleport, <=2ms clicks with zero typing."""
    return {
        'keystrokes': [],
        'mouse': [],
        'clicks': [
            {
                'type': 'click', 'target': 'BUTTON', 'x': 0, 'y': 0, 't': 1000,
                'atOrigin': True, 'keyRecent': False, 'movesBeforeClick': 0,
                'approachDistPx': 0, 'jumpDistPx': 0, 'interClickMs': 0,
                'downToClickMs': 1, 'keysSinceLastClick': 0, 'path': '/'
            },
            {
                'type': 'click', 'target': 'INPUT', 'x': 0, 'y': 0, 't': 1350,
                'atOrigin': True, 'keyRecent': False, 'movesBeforeClick': 0,
                'approachDistPx': 0, 'jumpDistPx': 0, 'interClickMs': 350,
                'downToClickMs': 1, 'keysSinceLastClick': 0, 'path': '/'
            },
            {
                'type': 'click', 'target': 'DIV', 'x': 0, 'y': 0, 't': 1700,
                'atOrigin': True, 'keyRecent': False, 'movesBeforeClick': 0,
                'approachDistPx': 0, 'jumpDistPx': 0, 'interClickMs': 350,
                'downToClickMs': 0, 'keysSinceLastClick': 0, 'path': '/'
            },
            {
                'type': 'click', 'target': 'BUTTON', 'x': 0, 'y': 0, 't': 2050,
                'atOrigin': True, 'keyRecent': False, 'movesBeforeClick': 0,
                'approachDistPx': 0, 'jumpDistPx': 0, 'interClickMs': 350,
                'downToClickMs': 1, 'keysSinceLastClick': 0, 'path': '/search'
            },
        ]
    }


def _selenium_teleport_batch():
    """Simulate Selenium element.click() jumping across distant coordinates with no mouse trail."""
    return {
        'keystrokes': [],
        'mouse': [],
        'clicks': [
            {
                'type': 'click', 'target': 'INPUT', 'x': 240, 'y': 320, 't': 1000,
                'atOrigin': False, 'keyRecent': False, 'movesBeforeClick': 0,
                'approachDistPx': 0, 'jumpDistPx': 0, 'interClickMs': 0,
                'downToClickMs': 2, 'keysSinceLastClick': 0, 'path': '/'
            },
            {
                'type': 'click', 'target': 'INPUT', 'x': 560, 'y': 320, 't': 1400,
                'atOrigin': False, 'keyRecent': False, 'movesBeforeClick': 0,
                'approachDistPx': 0, 'jumpDistPx': 320, 'interClickMs': 400,
                'downToClickMs': 2, 'keysSinceLastClick': 0, 'path': '/'
            },
            {
                'type': 'click', 'target': 'BUTTON', 'x': 980, 'y': 340, 't': 1800,
                'atOrigin': False, 'keyRecent': False, 'movesBeforeClick': 0,
                'approachDistPx': 0, 'jumpDistPx': 420, 'interClickMs': 400,
                'downToClickMs': 3, 'keysSinceLastClick': 0, 'path': '/'
            },
            {
                'type': 'click', 'target': 'BUTTON', 'x': 820, 'y': 510, 't': 2250,
                'atOrigin': False, 'keyRecent': False, 'movesBeforeClick': 1,
                'approachDistPx': 0, 'jumpDistPx': 233, 'interClickMs': 450,
                'downToClickMs': 2, 'keysSinceLastClick': 0, 'path': '/search'
            },
        ]
    }


def _human_click_batch():
    """Simulate natural human mouse cursor movement, press-release dwell, and typing."""
    return {
        'keystrokes': [
            {'type': 'keydown', 't': 900, 'flightTime': 145, 'isPassword': False},
            {'type': 'keydown', 't': 1080, 'flightTime': 180, 'isPassword': False},
            {'type': 'keydown', 't': 1190, 'flightTime': 110, 'isPassword': False},
            {'type': 'keydown', 't': 1420, 'flightTime': 230, 'isPassword': False},
        ],
        'mouse': [
            {'x': 210, 'y': 300, 't': 800},
            {'x': 230, 'y': 312, 't': 850},
            {'x': 245, 'y': 322, 't': 900},
        ],
        'clicks': [
            {
                'type': 'click', 'target': 'INPUT', 'x': 245, 'y': 322, 't': 940,
                'atOrigin': False, 'keyRecent': False, 'movesBeforeClick': 14,
                'approachDistPx': 160, 'jumpDistPx': 0, 'interClickMs': 0,
                'downToClickMs': 85, 'keysSinceLastClick': 2, 'path': '/'
            },
            {
                'type': 'click', 'target': 'DIV', 'x': 260, 'y': 410, 't': 2450,
                'atOrigin': False, 'keyRecent': False, 'movesBeforeClick': 9,
                'approachDistPx': 95, 'jumpDistPx': 89, 'interClickMs': 1510,
                'downToClickMs': 72, 'keysSinceLastClick': 4, 'path': '/'
            },
            {
                'type': 'click', 'target': 'INPUT', 'x': 555, 'y': 322, 't': 4120,
                'atOrigin': False, 'keyRecent': False, 'movesBeforeClick': 22,
                'approachDistPx': 320, 'jumpDistPx': 308, 'interClickMs': 1670,
                'downToClickMs': 94, 'keysSinceLastClick': 3, 'path': '/'
            },
            {
                'type': 'click', 'target': 'BUTTON', 'x': 980, 'y': 335, 't': 6200,
                'atOrigin': False, 'keyRecent': False, 'movesBeforeClick': 26,
                'approachDistPx': 440, 'jumpDistPx': 425, 'interClickMs': 2080,
                'downToClickMs': 68, 'keysSinceLastClick': 0, 'path': '/search'
            },
        ]
    }


def test_admin_detection_toggle_and_auth(client):
    """Non-admins cannot toggle detection; admin can disable and enable it cleanly."""
    res_anon = client.get('/api/admin/detection/status')
    assert res_anon.status_code == 401

    client.post('/api/auth/login', json={'username': 'testuser', 'password': 'password123'})
    res_user = client.post('/api/admin/detection/toggle', json={'enabled': False})
    assert res_user.status_code == 403
    client.post('/api/auth/logout')

    client.post('/api/auth/login', json={'username': 'admin', 'password': 'Admin@RailSim2026!'})
    off_res = client.post('/api/admin/detection/toggle', json={'enabled': False})
    assert off_res.status_code == 200
    assert off_res.get_json()['enabled'] is False

    on_res = client.post('/api/admin/detection/toggle', json={'enabled': True})
    assert on_res.status_code == 200
    assert on_res.get_json()['enabled'] is True


def test_human_clicks_allowed_without_ban(client, app):
    """Human cursor approach + typing cadence passes with low risk and no ban."""
    with app.app_context():
        set_detection_enabled(True, 'test')
        u = get_user_by_username('testuser')
        if u:
            unban_user_account(u['id'], 'test')

    login_res = client.post('/api/auth/login', json={'username': 'testuser', 'password': 'password123'})
    assert login_res.status_code == 200

    tel_res = client.post('/api/telemetry/event', json=_human_click_batch())
    assert tel_res.status_code == 200
    data = tel_res.get_json()
    assert data['banned'] is False
    assert data['riskScore'] < 50

    me_res = client.get('/api/auth/me').get_json()
    assert me_res['authenticated'] is True


def test_extension_mouse_click_detection_bans_and_admin_unbans(client, app):
    """Automated script clicks get detected and ban the account until admin unbans."""
    with app.app_context():
        set_detection_enabled(True, 'test')
        u = get_user_by_username('testuser')
        if u:
            unban_user_account(u['id'], 'test')

    # 1. Traveler logs in and triggers automated extension click pattern
    client.post('/api/auth/login', json={'username': 'testuser', 'password': 'password123'})
    tel_res = client.post('/api/telemetry/event', json=_bot_click_batch())
    assert tel_res.status_code == 200
    tel_data = tel_res.get_json()
    assert tel_data['banned'] is True
    assert tel_data['riskScore'] >= 75
    assert tel_data['banInfo']['username'] == 'testuser'

    # 2. Banned user cannot log in or create bookings
    relogin = client.post('/api/auth/login', json={'username': 'testuser', 'password': 'password123'})
    assert relogin.status_code == 403
    assert relogin.get_json()['banned'] is True

    book_res = client.post('/api/bookings/create', json={
        'trainId': 'T12951', 'travelClass': '3A', 'travelDate': '2026-12-10', 'quota': 'GN'
    })
    assert book_res.status_code in (401, 403)

    # 3. Admin sees user in banned list and unbans them
    client.post('/api/auth/login', json={'username': 'admin', 'password': 'Admin@RailSim2026!'})
    banned_res = client.get('/api/admin/detection/banned')
    assert banned_res.status_code == 200
    banned_list = banned_res.get_json()['bannedUsers']
    assert any(u['username'] == 'testuser' for u in banned_list)

    target_user = next(u for u in banned_list if u['username'] == 'testuser')
    unban_res = client.post(f"/api/admin/users/{target_user['id']}/unban")
    assert unban_res.status_code == 200
    assert unban_res.get_json()['success'] is True
    client.post('/api/auth/logout')

    # 4. Unbanned user regains direct access
    relogin_ok = client.post('/api/auth/login', json={'username': 'testuser', 'password': 'password123'})
    assert relogin_ok.status_code == 200
    assert relogin_ok.get_json()['success'] is True


def test_selenium_teleport_clicks_detected_when_enabled_but_allowed_when_disabled(client, app):
    """Disabled detection skips auto-banning; enabled detection catches Python/Selenium teleport clicks."""
    with app.app_context():
        u = get_user_by_username('testuser')
        if u:
            unban_user_account(u['id'], 'test')
        set_detection_enabled(False, 'test')

    # With detection disabled, script clicks are NOT banned
    client.post('/api/auth/login', json={'username': 'testuser', 'password': 'password123'})
    off_tel = client.post('/api/telemetry/event', json=_selenium_teleport_batch()).get_json()
    assert off_tel['detectionEnabled'] is False
    assert off_tel['banned'] is False

    # Re-enable detection -> next automated click sequence detects & bans
    with app.app_context():
        set_detection_enabled(True, 'test')

    on_tel = client.post('/api/telemetry/event', json=_selenium_teleport_batch()).get_json()
    assert on_tel['detectionEnabled'] is True
    assert on_tel['banned'] is True
    assert on_tel['riskScore'] >= 75

    # Clean up ban state after test
    with app.app_context():
        u = get_user_by_username('testuser')
        if u:
            unban_user_account(u['id'], 'test')


def test_human_login_followed_by_script_search_bans_before_payment(client, app):
    """Human logs in cleanly, then runs script on search -> banned right at search."""
    with app.app_context():
        set_detection_enabled(True, 'test')
        u = get_user_by_username('testuser')
        if u:
            unban_user_account(u['id'], 'test')

    client.post('/api/auth/login', json={'username': 'testuser', 'password': 'password123'})

    # Normal human clicks during login
    human_res = client.post('/api/telemetry/event', json=_human_click_batch()).get_json()
    assert human_res['banned'] is False

    # User switches to extension script at train search (3+ synthetic origin clicks)
    bot_res = client.post('/api/telemetry/event', json={
        'keystrokes': [],
        'mouse': [],
        'clicks': _bot_click_batch()['clicks'][:3]
    }).get_json()
    assert bot_res['banned'] is True
    assert bot_res['riskScore'] >= 75

    # Clean up ban state
    with app.app_context():
        u = get_user_by_username('testuser')
        if u:
            unban_user_account(u['id'], 'test')


def test_login_completes_then_search_enforces_ban(client, app):
    """Telemetry with enforce=False during login/inputs allows login; search with enforce=True bans immediately."""
    with app.app_context():
        set_detection_enabled(True, 'test')
        u = get_user_by_username('testuser')
        if u:
            unban_user_account(u['id'], 'test')

    # 1. Login succeeds cleanly
    login_res = client.post('/api/auth/login', json={'username': 'testuser', 'password': 'password123'})
    assert login_res.status_code == 200

    # 2. Pre-search telemetry with enforce=False does NOT prematurely ban or log out user
    pre_res = client.post('/api/telemetry/event', json={
        **_bot_click_batch(),
        'enforce': False
    }).get_json()
    assert pre_res['banned'] is False
    assert client.get('/api/auth/me').get_json()['authenticated'] is True

    # 3. Search trigger (enforce=True / risk-score check) immediately bans
    search_res = client.post('/api/telemetry/event', json={
        'keystrokes': [],
        'mouse': [],
        'clicks': [_bot_click_batch()['clicks'][-1]],
        'enforce': True
    }).get_json()
    assert search_res['banned'] is True
    assert search_res['riskScore'] >= 75

    # Clean up ban state
    with app.app_context():
        u = get_user_by_username('testuser')
        if u:
            unban_user_account(u['id'], 'test')
