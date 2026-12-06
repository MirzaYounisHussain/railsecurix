"""
RailSecurix - Behavioral Mouse-Clicking & Multi-Signal Bot Detector
Analyzes physical interaction telemetry (mouse clicks, cursor approach trajectories,
press-release timing, keystroke cadence, and scroll dynamics) without inspecting
automation flags or browser user-agent tokens.
"""

import math
from typing import Any, Dict, List


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        return float(val)
    except (TypeError, ValueError):
        return default


def _safe_int(val: Any, default: int = 0) -> int:
    try:
        return int(val)
    except (TypeError, ValueError):
        return default


def _stddev(values: List[float]) -> float:
    if len(values) < 2:
        return 0.0
    mean = sum(values) / len(values)
    variance = sum((v - mean) ** 2 for v in values) / len(values)
    return math.sqrt(variance)


def evaluate_session_behavior(session_state: Dict[str, Any]) -> Dict[str, Any]:
    """
    Evaluate accumulated behavioral telemetry for a session and return a risk
    assessment with explainable signals and a binary detection verdict.
    """
    clicks: List[Dict[str, Any]] = session_state.get('click_history', [])
    flight_times: List[float] = session_state.get('flight_times', [])
    total_keystrokes = _safe_int(session_state.get('keystrokes', 0))
    total_mouse_moves = _safe_int(session_state.get('mouse_events', 0))
    total_clicks = _safe_int(session_state.get('clicks', len(clicks)))
    total_scrolls = _safe_int(session_state.get('scrolls', 0))

    # Inspect the most recent interaction window PLUS trailing automated streak
    # so prior human browsing cannot mask switching to a script mid-flow.
    recent_clicks = clicks[-12:] if clicks else []

    # Exclude genuine keyboard Enter submits from pointer-origin checks
    pointer_clicks = [
        c for c in recent_clicks
        if not (bool(c.get('atOrigin')) and bool(c.get('keyRecent')) and str(c.get('target', '')).upper() == 'BUTTON')
    ]

    # Check if the trailing 3-4 clicks form a pure automated streak
    for window_len in (4, 3):
        if len(pointer_clicks) >= window_len:
            trailing_window = pointer_clicks[-window_len:]
            trailing_bot_hits = sum(
                1 for c in trailing_window
                if _safe_int(c.get('movesBeforeClick', 0)) <= 1
                and 0 <= _safe_float(c.get('downToClickMs', -1.0)) <= 4.0
                and (bool(c.get('atOrigin')) or _safe_float(c.get('jumpDistPx', 0.0)) >= 40.0)
            )
            if trailing_bot_hits == window_len and len(pointer_clicks) > window_len:
                pointer_clicks = trailing_window
                break

    if len(pointer_clicks) < 3:
        return {
            'risk_score': 14,
            'is_bot': False,
            'reason': '',
            'security_action': 'ALLOW (Collecting Baseline Telemetry)',
            'explainability': [
                {
                    'feature': 'Mouse Clicking & Approach Kinematics',
                    'weight': 0.45,
                    'verdict': f'Monitoring ({len(pointer_clicks)} pointer interactions recorded)'
                },
                {
                    'feature': 'Typing Flight Time Variance',
                    'weight': 0.30,
                    'verdict': 'Normal human distribution'
                },
                {
                    'feature': 'Scroll & Navigation Cadence',
                    'weight': 0.25,
                    'verdict': 'Baseline observation active'
                }
            ],
            'stats': {
                'total_clicks': total_clicks,
                'recent_pointer_clicks': len(pointer_clicks),
                'mouse_events': total_mouse_moves,
                'keystrokes': total_keystrokes,
                'scrolls': total_scrolls,
            }
        }

    n = len(pointer_clicks)
    zero_approach_clicks = 0
    teleport_clicks = 0
    origin_clicks = 0
    instant_press_clicks = 0
    inter_click_intervals: List[float] = []
    approach_distances: List[float] = []

    for idx, c in enumerate(pointer_clicks):
        moves_before = _safe_int(c.get('movesBeforeClick', 0))
        approach_dist = _safe_float(c.get('approachDistPx', 0.0))
        jump_dist = _safe_float(c.get('jumpDistPx', 0.0))
        down_to_click = _safe_float(c.get('downToClickMs', -1.0))
        inter_click = _safe_float(c.get('interClickMs', 0.0))
        at_origin = bool(c.get('atOrigin'))

        approach_distances.append(approach_dist)
        if 0 < inter_click < 15000 and idx > 0:
            inter_click_intervals.append(inter_click)

        if at_origin:
            origin_clicks += 1

        if moves_before == 0 and (at_origin or jump_dist >= 40.0):
            zero_approach_clicks += 1

        if moves_before <= 1 and jump_dist >= 60.0:
            teleport_clicks += 1

        if 0 <= down_to_click <= 4.0:
            instant_press_clicks += 1

    zero_approach_ratio = zero_approach_clicks / n
    origin_ratio = origin_clicks / n
    instant_ratio = instant_press_clicks / n
    teleport_ratio = teleport_clicks / n
    mean_approach = sum(approach_distances) / n
    mean_inter_click = (sum(inter_click_intervals) / len(inter_click_intervals)) if inter_click_intervals else 2000.0
    std_inter_click = _stddev(inter_click_intervals)

    # Check keystroke activity during the recent click burst
    keystrokes_in_window = sum(_safe_int(c.get('keysSinceLastClick', 0)) for c in pointer_clicks)
    recent_flights = flight_times[-25:]
    flight_std = _stddev(recent_flights) if len(recent_flights) >= 8 else None

    score = 12.0
    active_signals = 0
    reasons: List[str] = []
    explainability: List[Dict[str, Any]] = []

    # Channel 1: Zero-Approach / Cursor Teleportation Mouse Clicks
    if (zero_approach_ratio >= 0.70 and zero_approach_clicks >= 3) or (teleport_ratio >= 0.65 and teleport_clicks >= 3):
        score += 38.0
        active_signals += 1
        reasons.append(f"{max(zero_approach_clicks, teleport_clicks)}/{n} clicks had no cursor approach trajectory")
        explainability.append({
            'feature': 'Cursor Approach & Click Kinematics',
            'weight': 0.40,
            'verdict': f'Anomalous teleportation ({zero_approach_clicks}/{n} clicks without mouse trajectory)'
        })
    elif zero_approach_ratio >= 0.45 and zero_approach_clicks >= 2:
        score += 18.0
        explainability.append({
            'feature': 'Cursor Approach & Click Kinematics',
            'weight': 0.40,
            'verdict': f'Elevated low-approach clicks ({zero_approach_clicks}/{n})'
        })
    else:
        explainability.append({
            'feature': 'Cursor Approach & Click Kinematics',
            'weight': 0.40,
            'verdict': f'Natural cursor trajectory (avg {mean_approach:.0f}px approach)'
        })

    # Channel 2: Non-Pointer Origin (0,0) Clicks (synthetic DOM dispatch)
    if origin_ratio >= 0.60 and origin_clicks >= 3:
        score += 28.0
        active_signals += 1
        reasons.append(f"{origin_clicks}/{n} synthetic zero-coordinate clicks detected")
        explainability.append({
            'feature': 'Pointer Coordinate Distribution',
            'weight': 0.25,
            'verdict': f'Synthetic origin (0,0) clicks ({origin_clicks}/{n})'
        })
    else:
        explainability.append({
            'feature': 'Pointer Coordinate Distribution',
            'weight': 0.25,
            'verdict': 'Valid spatial click coordinates'
        })

    # Channel 3: Press-Release Timing Compression (mousedown -> click <= 4ms)
    if instant_ratio >= 0.65 and instant_press_clicks >= 3:
        score += 22.0
        active_signals += 1
        reasons.append(f"{instant_press_clicks}/{n} clicks executed in <= 4ms press-release time")
        explainability.append({
            'feature': 'Mouse Button Dwell Latency',
            'weight': 0.15,
            'verdict': f'Robotic <=4ms click actuation ({instant_press_clicks}/{n})'
        })

    # Channel 4: Keystroke Absence / Mechanical Cadence During Multi-Step Workflow
    if keystrokes_in_window == 0 and n >= 3:
        score += 18.0
        active_signals += 1
        reasons.append('Automated form/workflow clicks with zero keystroke dynamics')
        explainability.append({
            'feature': 'Keystroke & Input Cadence',
            'weight': 0.15,
            'verdict': 'Zero keystroke events across automated workflow clicks'
        })
    elif flight_std is not None and flight_std < 12.0:
        score += 16.0
        active_signals += 1
        reasons.append(f'Robotic constant typing interval (std={flight_std:.1f}ms)')
        explainability.append({
            'feature': 'Keystroke & Input Cadence',
            'weight': 0.15,
            'verdict': f'Uniform machine typing cadence (std={flight_std:.1f}ms)'
        })
    else:
        explainability.append({
            'feature': 'Keystroke & Input Cadence',
            'weight': 0.15,
            'verdict': 'Natural human keystroke dynamics'
        })

    # Channel 5: Rapid Automated Click Burst Cadence
    if len(inter_click_intervals) >= 2 and mean_inter_click < 900.0 and (mean_approach < 15.0 or std_inter_click < 220.0):
        score += 12.0
        active_signals += 1
        reasons.append(f'Rapid automated click cadence (avg {mean_inter_click:.0f}ms between clicks)')

    final_score = max(0, min(100, int(round(score))))
    is_bot = (final_score >= 75) and (n >= 3) and (active_signals >= 2)

    if is_bot:
        security_action = 'BANNED (Automated Script / Bot Detected)'
        summary_reason = '; '.join(reasons[:3]) or 'Automated mouse-clicking pattern detected'
    elif final_score >= 45:
        security_action = 'CHALLENGE (Elevated Velocity)'
        summary_reason = '; '.join(reasons[:2])
    else:
        security_action = 'ALLOW (Normal Access)'
        summary_reason = ''

    return {
        'risk_score': final_score,
        'is_bot': is_bot,
        'reason': summary_reason,
        'security_action': security_action,
        'explainability': explainability[:4],
        'stats': {
            'total_clicks': total_clicks,
            'recent_pointer_clicks': n,
            'zero_approach_clicks': zero_approach_clicks,
            'teleport_clicks': teleport_clicks,
            'origin_clicks': origin_clicks,
            'instant_press_clicks': instant_press_clicks,
            'keystrokes': total_keystrokes,
            'keystrokes_in_window': keystrokes_in_window,
            'mouse_events': total_mouse_moves,
            'scrolls': total_scrolls,
            'mean_inter_click_ms': round(mean_inter_click, 1),
        }
    }
