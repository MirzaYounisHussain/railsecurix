"""
Authentication and Role-Based Authorization Decorators for RailSim Express.
Strictly verifies roles server-side to prevent unauthorized access.
"""

from functools import wraps
from flask import session, redirect, url_for, flash, abort, render_template, request, jsonify
from database.db import get_user_by_id

def login_required(f):
    """Ensure user is signed in and not banned before accessing protected routes."""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            if request.path.startswith('/api/'):
                return jsonify({'error': 'Unauthorized', 'message': 'Please log in to continue.'}), 401
            flash('Please log in to continue.', 'warning')
            return redirect(url_for('login'))

        user = get_user_by_id(session['user_id'])
        if user and ('is_banned' in user.keys()) and int(user['is_banned'] or 0) == 1:
            reason = user['banned_reason'] or 'Automated script / bot activity detected.'
            username = user['username']
            for k in ('user_id', 'username', 'role', 'full_name', 'email'):
                session.pop(k, None)
            if request.path.startswith('/api/'):
                return jsonify({
                    'error': 'Account Banned',
                    'banned': True,
                    'username': username,
                    'bannedReason': reason,
                    'message': f"Account '{username}' is banned: {reason}"
                }), 403
            flash(f"Account '{username}' has been banned: {reason}", 'danger')
            return redirect(url_for('login'))

        return f(*args, **kwargs)
    return decorated_function

def admin_required(f):
    """
    Ensure user is signed in AND possesses the 'admin' role.
    Rejects unauthorized access with HTTP 403 Forbidden.
    """
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            if request.path.startswith('/api/'):
                return jsonify({'error': 'Unauthorized', 'message': 'Administrative authentication required.'}), 401
            flash('Administrative authentication required.', 'danger')
            return redirect(url_for('login'))
        if session.get('role') != 'admin':
            if request.path.startswith('/api/'):
                return jsonify({'error': 'Forbidden', 'message': 'Administrative privileges required.'}), 403
            return render_template('403.html'), 403
        return f(*args, **kwargs)
    return decorated_function
