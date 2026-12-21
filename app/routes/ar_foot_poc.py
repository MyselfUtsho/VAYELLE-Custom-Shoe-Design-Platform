"""
Isolated Flask Blueprint for Phase 2A AR Foot-Tracking Feasibility Prototype.

Tests whether MediaPipe Pose Landmarker can detect and track both feet
in first-person top-down (Condition A) and angled lower-leg (Condition B)
mobile camera views. Completely independent of Foot Scanner and Full 3D Viewer.
"""

from flask import Blueprint, render_template

ar_foot_poc_bp = Blueprint('ar_foot_poc', __name__)


@ar_foot_poc_bp.route('/experimental/ar-foot-poc', methods=['GET'])
def ar_foot_poc_page():
    """Render the isolated AR foot-tracking feasibility test page."""
    return render_template('ar_foot_poc.html')
