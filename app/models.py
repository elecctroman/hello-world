from __future__ import annotations

import json
import secrets
from datetime import datetime, timedelta
from typing import Any

from flask_login import UserMixin
from werkzeug.security import check_password_hash, generate_password_hash

from . import db, login_manager


class TimestampMixin:
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class User(UserMixin, TimestampMixin, db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(50), default="dealer")
    balance = db.Column(db.Float, default=0.0)
    is_active = db.Column(db.Boolean, default=True)

    orders = db.relationship("Order", back_populates="user", cascade="all, delete-orphan")
    tickets = db.relationship("SupportTicket", back_populates="user", cascade="all, delete-orphan")

    def set_password(self, password: str) -> None:
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)

    def get_id(self) -> str:
        return str(self.id)


@login_manager.user_loader
def load_user(user_id: str) -> User | None:
    return User.query.get(int(user_id))


class Package(TimestampMixin, db.Model):
    __tablename__ = "packages"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    price = db.Column(db.Float, nullable=False)
    description = db.Column(db.Text, default="")
    initial_balance = db.Column(db.Float, default=0.0)
    is_active = db.Column(db.Boolean, default=True)

    orders = db.relationship("Order", back_populates="package")


class Order(TimestampMixin, db.Model):
    __tablename__ = "orders"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    package_id = db.Column(db.Integer, db.ForeignKey("packages.id"), nullable=False)
    status = db.Column(db.String(50), default="pending")
    form_payload = db.Column(db.Text, default="{}")
    payment_reference = db.Column(db.String(120), nullable=False)

    user = db.relationship("User", back_populates="orders")
    package = db.relationship("Package", back_populates="orders")

    def set_form_data(self, payload: dict[str, Any]) -> None:
        self.form_payload = json.dumps(payload)

    def get_form_data(self) -> dict[str, Any]:
        try:
            return json.loads(self.form_payload)
        except json.JSONDecodeError:
            return {}


class PasswordResetToken(TimestampMixin, db.Model):
    __tablename__ = "password_reset_tokens"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    token = db.Column(db.String(120), unique=True, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)

    user = db.relationship("User")

    @classmethod
    def create_for_user(cls, user: User, expires_in_minutes: int = 30) -> "PasswordResetToken":
        token = secrets.token_urlsafe(32)
        expires_at = datetime.utcnow() + timedelta(minutes=expires_in_minutes)
        instance = cls(user=user, token=token, expires_at=expires_at)
        db.session.add(instance)
        db.session.commit()
        return instance

    def is_expired(self) -> bool:
        return datetime.utcnow() > self.expires_at


class Category(TimestampMixin, db.Model):
    __tablename__ = "categories"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), unique=True, nullable=False)

    products = db.relationship("Product", back_populates="category", cascade="all, delete-orphan")


class Product(TimestampMixin, db.Model):
    __tablename__ = "products"

    id = db.Column(db.Integer, primary_key=True)
    category_id = db.Column(db.Integer, db.ForeignKey("categories.id"), nullable=False)
    name = db.Column(db.String(120), nullable=False)
    description = db.Column(db.Text, default="")
    price = db.Column(db.Float, default=0.0)
    status = db.Column(db.String(50), default="processing")

    category = db.relationship("Category", back_populates="products")


class BalanceTransaction(TimestampMixin, db.Model):
    __tablename__ = "balance_transactions"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    amount = db.Column(db.Float, nullable=False)
    type = db.Column(db.String(50), nullable=False)
    description = db.Column(db.String(255), default="")

    user = db.relationship("User")


class SupportTicket(TimestampMixin, db.Model):
    __tablename__ = "support_tickets"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    subject = db.Column(db.String(255), nullable=False)
    message = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(50), default="open")

    responses = db.relationship(
        "SupportResponse", back_populates="ticket", cascade="all, delete-orphan"
    )
    user = db.relationship("User", back_populates="tickets")


class SupportResponse(TimestampMixin, db.Model):
    __tablename__ = "support_responses"

    id = db.Column(db.Integer, primary_key=True)
    ticket_id = db.Column(db.Integer, db.ForeignKey("support_tickets.id"), nullable=False)
    author_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    message = db.Column(db.Text, nullable=False)

    ticket = db.relationship("SupportTicket", back_populates="responses")
    author = db.relationship("User")


class EmailLog(TimestampMixin, db.Model):
    __tablename__ = "email_logs"

    id = db.Column(db.Integer, primary_key=True)
    recipient = db.Column(db.String(255), nullable=False)
    subject = db.Column(db.String(255), nullable=False)
    body = db.Column(db.Text, nullable=False)


class TelegramLog(TimestampMixin, db.Model):
    __tablename__ = "telegram_logs"

    id = db.Column(db.Integer, primary_key=True)
    chat_id = db.Column(db.String(120), nullable=False)
    message = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(50), default="queued")
