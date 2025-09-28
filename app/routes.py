from __future__ import annotations

import secrets

from flask import Blueprint, abort, flash, redirect, render_template, request, url_for
from flask_login import current_user, login_required, login_user, logout_user

from . import db
from .models import (
    BalanceTransaction,
    Category,
    Order,
    Package,
    PasswordResetToken,
    Product,
    SupportResponse,
    SupportTicket,
    User,
)
from .services.email import send_email
from .services.telegram import send_telegram_message


auth_bp = Blueprint("auth", __name__)
admin_bp = Blueprint("admin", __name__)
dealer_bp = Blueprint("dealer", __name__)


@auth_bp.route("/", methods=["GET", "POST"])
def login():
    if current_user.is_authenticated:
        if current_user.role == "admin":
            return redirect(url_for("admin.dashboard"))
        return redirect(url_for("dealer.dashboard"))

    if request.method == "POST":
        email = request.form.get("email", "").lower()
        password = request.form.get("password", "")

        user = User.query.filter_by(email=email).first()
        if user and user.check_password(password):
            if not user.is_active:
                flash("Hesabınız pasif durumda, lütfen yönetici ile iletişime geçin.", "danger")
            else:
                login_user(user, remember=True)
                flash("Başarıyla giriş yaptınız.", "success")
                if user.role == "admin":
                    return redirect(url_for("admin.dashboard"))
                return redirect(url_for("dealer.dashboard"))
        else:
            flash("Geçersiz kullanıcı adı veya şifre.", "danger")

    return render_template("auth/login.html")


@auth_bp.route("/logout")
@login_required
def logout():
    logout_user()
    flash("Oturumunuz kapatıldı.", "info")
    return redirect(url_for("auth.login"))


@auth_bp.route("/register", methods=["GET", "POST"])
def register():
    packages = Package.query.filter_by(is_active=True).all()
    if request.method == "POST":
        selected_package_id = request.form.get("package_id")
        email = request.form.get("email", "").lower()
        full_name = request.form.get("full_name")
        company_name = request.form.get("company_name")
        phone = request.form.get("phone")
        payment_reference = request.form.get("payment_reference")
        additional_notes = request.form.get("additional_notes")

        if not selected_package_id:
            flash("Lütfen bir paket seçiniz.", "danger")
            return render_template("auth/register.html", packages=packages)

        if User.query.filter_by(email=email).first():
            flash("Bu e-posta adresi ile kayıtlı bir kullanıcı zaten mevcut.", "danger")
            return render_template("auth/register.html", packages=packages)

        package = Package.query.filter_by(id=selected_package_id, is_active=True).first()
        if not package:
            flash("Seçilen paket bulunamadı.", "danger")
            return render_template("auth/register.html", packages=packages)

        password = secrets.token_urlsafe(8)
        user = User(
            email=email,
            role="dealer",
            balance=package.initial_balance,
            is_active=False,
        )
        user.set_password(password)
        db.session.add(user)
        db.session.commit()

        order = Order(user=user, package=package, payment_reference=payment_reference)
        order.set_form_data(
            {
                "full_name": full_name,
                "company_name": company_name,
                "phone": phone,
                "additional_notes": additional_notes,
                "initial_password": password,
            }
        )
        db.session.add(order)
        db.session.commit()

        flash(
            "Siparişiniz alındı. Ödeme onayı ve yönetici onayından sonra giriş bilgileriniz e-posta ile iletilecektir.",
            "success",
        )
        return redirect(url_for("auth.login"))

    return render_template("auth/register.html", packages=packages)


@auth_bp.route("/forgot-password", methods=["GET", "POST"])
def forgot_password():
    if request.method == "POST":
        email = request.form.get("email", "").lower()
        user = User.query.filter_by(email=email).first()
        if user:
            token = PasswordResetToken.create_for_user(user)
            reset_link = url_for("auth.reset_password", token=token.token, _external=True)
            body = render_template("emails/reset_password.txt", reset_link=reset_link)
            send_email(email, "Şifre sıfırlama talebiniz", body)
        flash("Eğer kayıtlı bir hesabınız varsa talimatlar e-posta adresinize gönderildi.", "info")
        return redirect(url_for("auth.login"))

    return render_template("auth/forgot_password.html")


@auth_bp.route("/reset-password/<token>", methods=["GET", "POST"])
def reset_password(token: str):
    reset_token = PasswordResetToken.query.filter_by(token=token).first()
    if not reset_token or reset_token.is_expired():
        flash("Şifre sıfırlama bağlantısı geçersiz veya süresi dolmuş.", "danger")
        return redirect(url_for("auth.login"))

    if request.method == "POST":
        password = request.form.get("password")
        confirm_password = request.form.get("confirm_password")
        if password != confirm_password:
            flash("Şifreler eşleşmiyor.", "danger")
        elif len(password or "") < 8:
            flash("Şifreniz en az 8 karakter olmalıdır.", "danger")
        else:
            reset_token.user.set_password(password)
            db.session.delete(reset_token)
            db.session.commit()
            flash("Şifreniz güncellendi, giriş yapabilirsiniz.", "success")
            return redirect(url_for("auth.login"))

    return render_template("auth/reset_password.html")


@admin_bp.before_request
@login_required
def require_admin_role() -> None:
    if not current_user.is_authenticated or current_user.role != "admin":
        abort(403)


@admin_bp.route("/")
def dashboard():
    user_count = User.query.count()
    package_count = Package.query.count()
    open_orders = Order.query.filter_by(status="pending").count()
    return render_template(
        "admin/dashboard.html",
        user_count=user_count,
        package_count=package_count,
        open_orders=open_orders,
    )


@admin_bp.route("/users", methods=["GET", "POST"])
def manage_users():
    if request.method == "POST":
        email = request.form.get("email", "").lower()
        password = request.form.get("password")
        role = request.form.get("role", "dealer")
        balance = float(request.form.get("balance", 0))

        if User.query.filter_by(email=email).first():
            flash("E-posta adresi zaten kullanımda.", "danger")
        else:
            user = User(email=email, role=role, balance=balance)
            user.set_password(password)
            db.session.add(user)
            db.session.commit()
            flash("Yeni kullanıcı oluşturuldu.", "success")

    users = User.query.order_by(User.created_at.desc()).all()
    return render_template("admin/users.html", users=users)


@admin_bp.route("/packages", methods=["GET", "POST"])
def manage_packages():
    if request.method == "POST":
        action = request.form.get("action")
        if action == "create":
            package = Package(
                name=request.form.get("name"),
                price=float(request.form.get("price", 0)),
                initial_balance=float(request.form.get("initial_balance", 0)),
                description=request.form.get("description"),
                is_active=bool(request.form.get("is_active")),
            )
            db.session.add(package)
            db.session.commit()
            flash("Paket eklendi.", "success")
        elif action == "delete":
            package_id = request.form.get("package_id")
            package = Package.query.get(package_id)
            if package:
                db.session.delete(package)
                db.session.commit()
                flash("Paket silindi.", "info")
    packages = Package.query.order_by(Package.created_at.desc()).all()
    return render_template("admin/packages.html", packages=packages)


@admin_bp.route("/orders", methods=["GET", "POST"])
def manage_orders():
    if request.method == "POST":
        order_id = request.form.get("order_id")
        status = request.form.get("status")
        order = Order.query.get(order_id)
        if order:
            previous_status = order.status
            order.status = status

            if status == "delivered" and previous_status != "delivered":
                payload = order.get_form_data()
                password = payload.get("initial_password")
                if not password:
                    password = secrets.token_urlsafe(8)
                    payload["initial_password"] = password
                    order.user.set_password(password)
                order.user.is_active = True
                order.set_form_data(payload)
                db.session.commit()

                email_body = render_template(
                    "emails/welcome.txt",
                    email=order.user.email,
                    password=password,
                    package=order.package,
                )
                send_email(order.user.email, "Bayi paneli erişim bilgileriniz", email_body)

                message = f"Sipariş #{order.id} teslim edildi. Kullanıcı: {order.user.email}"
                send_telegram_message(message)
            else:
                db.session.commit()

            flash("Sipariş durumu güncellendi.", "success")
    orders = Order.query.order_by(Order.created_at.desc()).all()
    return render_template("admin/orders.html", orders=orders)


@admin_bp.route("/categories", methods=["GET", "POST"])
def manage_categories():
    if request.method == "POST":
        name = request.form.get("name")
        if name:
            category = Category(name=name)
            db.session.add(category)
            db.session.commit()
            flash("Kategori eklendi.", "success")
    categories = Category.query.all()
    return render_template("admin/categories.html", categories=categories)


@admin_bp.route("/products", methods=["GET", "POST"])
def manage_products():
    categories = Category.query.all()
    if request.method == "POST":
        product = Product(
            category_id=request.form.get("category_id"),
            name=request.form.get("name"),
            price=float(request.form.get("price", 0)),
            description=request.form.get("description"),
        )
        db.session.add(product)
        db.session.commit()
        flash("Ürün eklendi.", "success")
    products = Product.query.order_by(Product.created_at.desc()).all()
    return render_template("admin/products.html", products=products, categories=categories)


@admin_bp.route("/balances", methods=["POST"])
def update_balance():
    user_id = request.form.get("user_id")
    amount = float(request.form.get("amount", 0))
    description = request.form.get("description", "Yönetici bakiye güncellemesi")

    user = User.query.get(user_id)
    if user:
        user.balance += amount
        transaction = BalanceTransaction(user=user, amount=amount, type="admin", description=description)
        db.session.add(transaction)
        db.session.commit()
        flash("Bakiye güncellendi.", "success")
    else:
        flash("Kullanıcı bulunamadı.", "danger")
    return redirect(url_for("admin.manage_users"))


@admin_bp.route("/tickets", methods=["GET", "POST"])
def manage_tickets():
    if request.method == "POST":
        ticket_id = request.form.get("ticket_id")
        response_message = request.form.get("message")
        ticket = SupportTicket.query.get(ticket_id)
        if ticket:
            response = SupportResponse(ticket=ticket, author=current_user, message=response_message)
            if request.form.get("close_ticket"):
                ticket.status = "closed"
            db.session.add(response)
            db.session.commit()
            flash("Destek talebine yanıt verildi.", "success")
    tickets = SupportTicket.query.order_by(SupportTicket.created_at.desc()).all()
    return render_template("admin/tickets.html", tickets=tickets)


@dealer_bp.before_request
@login_required
def require_dealer_role() -> None:
    if not current_user.is_authenticated or current_user.role not in {"dealer", "admin"}:
        abort(403)


@dealer_bp.route("/")
def dashboard():
    recent_orders = Order.query.filter_by(user_id=current_user.id).order_by(Order.created_at.desc()).limit(5)
    tickets = SupportTicket.query.filter_by(user_id=current_user.id).order_by(SupportTicket.created_at.desc()).limit(5)
    return render_template(
        "dealer/dashboard.html",
        balance=current_user.balance,
        recent_orders=recent_orders,
        tickets=tickets,
    )


@dealer_bp.route("/orders", methods=["GET", "POST"])
def place_order():
    packages = Package.query.filter_by(is_active=True).all()
    if request.method == "POST":
        package_id = request.form.get("package_id")
        payment_reference = request.form.get("payment_reference")
        details = {
            "project_name": request.form.get("project_name"),
            "notes": request.form.get("notes"),
        }
        package = Package.query.get(package_id)
        if not package:
            flash("Paket bulunamadı.", "danger")
        else:
            order = Order(user=current_user, package=package, payment_reference=payment_reference)
            order.set_form_data(details)
            db.session.add(order)
            db.session.commit()
            flash("Siparişiniz oluşturuldu, ödeme onayı bekleniyor.", "success")
            return redirect(url_for("dealer.orders"))
    orders = Order.query.filter_by(user_id=current_user.id).order_by(Order.created_at.desc()).all()
    return render_template("dealer/orders.html", orders=orders, packages=packages)


@dealer_bp.route("/tickets", methods=["GET", "POST"])
def tickets():
    if request.method == "POST":
        subject = request.form.get("subject")
        message = request.form.get("message")
        ticket = SupportTicket(user=current_user, subject=subject, message=message)
        db.session.add(ticket)
        db.session.commit()
        flash("Destek talebiniz oluşturuldu.", "success")
        return redirect(url_for("dealer.tickets"))

    tickets = SupportTicket.query.filter_by(user_id=current_user.id).order_by(SupportTicket.created_at.desc()).all()
    return render_template("dealer/tickets.html", tickets=tickets)


@dealer_bp.route("/products")
def products():
    categories = Category.query.all()
    products = Product.query.all()
    return render_template("dealer/products.html", categories=categories, products=products)


@dealer_bp.route("/balance", methods=["GET", "POST"])
def balance():
    if request.method == "POST":
        amount = float(request.form.get("amount", 0))
        reference = request.form.get("reference")
        transaction = BalanceTransaction(
            user=current_user,
            amount=amount,
            type="topup",
            description=f"Talep edilen yükleme: {reference}",
        )
        db.session.add(transaction)
        db.session.commit()
        flash("Bakiye yükleme talebiniz alınmıştır.", "info")
        return redirect(url_for("dealer.balance"))

    transactions = BalanceTransaction.query.filter_by(user_id=current_user.id).order_by(BalanceTransaction.created_at.desc()).all()
    return render_template("dealer/balance.html", transactions=transactions)


@dealer_bp.route("/tickets/<int:ticket_id>", methods=["POST"])
def reply_ticket(ticket_id: int):
    ticket = SupportTicket.query.filter_by(id=ticket_id, user_id=current_user.id).first_or_404()
    message = request.form.get("message")
    response = SupportResponse(ticket=ticket, author=current_user, message=message)
    ticket.status = "answered"
    db.session.add(response)
    db.session.commit()
    flash("Mesajınız gönderildi.", "success")
    return redirect(url_for("dealer.tickets"))
