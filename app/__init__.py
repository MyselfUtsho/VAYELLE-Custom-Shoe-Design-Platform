import os
from flask import Flask, render_template
from config import Config

def create_app(config_class=Config):
    app = Flask(
        __name__,
        static_folder='static',
        template_folder='templates'
    )
    app.config.from_object(config_class)

    # Register Blueprints
    from app.services.catalog_service import get_studio_catalog_groups, get_studio_catalog_shoes
    from app.routes.main import main_bp
    from app.routes.auth import auth_bp
    from app.routes.manager import manager_bp
    from app.routes.colors import colors_bp
    from app.routes.account import account_bp
    from app.routes.checkout import checkout_bp
    from app.routes.designs import designs_bp
    from app.routes.outfit import outfit_bp
    from app.routes.catalog import catalog_bp
    from app.routes.studio import studio_bp
    from app.routes.foot_measure import foot_measure_bp
    from app.routes.ar_foot_poc import ar_foot_poc_bp
    from app.routes.ar_tryon import ar_tryon_bp
    from app.routes.snap_ar_poc import snap_ar_poc_bp

    app.register_blueprint(main_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(manager_bp)
    app.register_blueprint(colors_bp)
    app.register_blueprint(account_bp)
    app.register_blueprint(checkout_bp)
    app.register_blueprint(designs_bp)
    app.register_blueprint(outfit_bp)
    app.register_blueprint(catalog_bp)
    app.register_blueprint(studio_bp)
    app.register_blueprint(foot_measure_bp)
    app.register_blueprint(ar_foot_poc_bp)
    app.register_blueprint(ar_tryon_bp)
    app.register_blueprint(snap_ar_poc_bp)

    # Template context helpers
    @app.context_processor
    def inject_helpers():
        def bdt(amount):
            try:
                return f"৳{float(amount):,.0f}"
            except (ValueError, TypeError):
                return f"৳{amount}"
        return dict(bdt=bdt, nav_catalog_shoes=get_studio_catalog_shoes(), nav_catalog_groups=get_studio_catalog_groups())

    # Error handlers
    @app.errorhandler(404)
    def page_not_found(e):
        return render_template('base.html', content="<div class='section-container' style='text-align:center;padding:80px 20px;'><h1 style='font-size:4rem;color:var(--accent);'>404</h1><h2>Page Not Found</h2><p style='color:var(--text-muted);margin:16px 0;'>The page you are looking for does not exist.</p><a href='/' class='btn btn-primary'>Return Home</a></div>"), 404

    @app.errorhandler(403)
    def access_forbidden(e):
        return render_template('base.html', content="<div class='section-container' style='text-align:center;padding:80px 20px;'><h1 style='font-size:4rem;color:var(--accent);'>403</h1><h2>Access Denied</h2><p style='color:var(--text-muted);margin:16px 0;'>You do not have permission to view this manager resource.</p><a href='/' class='btn btn-primary'>Return Home</a></div>"), 403

    return app
