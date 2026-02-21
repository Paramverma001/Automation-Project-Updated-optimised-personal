"""Email sending utilities using SMTP."""

import logging
from typing import Optional
import aiosmtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

from app.config import settings

logger = logging.getLogger(__name__)


async def send_email(
    to_email: str,
    subject: str,
    html_body: str,
    text_body: Optional[str] = None,
) -> bool:
    """
    Send email via SMTP.
    
    Args:
        to_email: Recipient email address
        subject: Email subject
        html_body: HTML email body
        text_body: Plain text email body (optional)
    
    Returns:
        True if sent successfully, False otherwise
    """
    if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        logger.warning(f"SMTP not configured. Would send email to {to_email}: {subject}")
        logger.warning("Set SMTP_USER and SMTP_PASSWORD in .env to enable email sending")
        return False
    
    try:
        message = MIMEMultipart("alternative")
        message["Subject"] = subject
        message["From"] = settings.SMTP_FROM
        message["To"] = to_email
        
        if text_body:
            text_part = MIMEText(text_body, "plain")
            message.attach(text_part)
        
        html_part = MIMEText(html_body, "html")
        message.attach(html_part)
        
        await aiosmtplib.send(
            message,
            hostname=settings.SMTP_HOST,
            port=settings.SMTP_PORT,
            username=settings.SMTP_USER,
            password=settings.SMTP_PASSWORD,
            use_tls=settings.SMTP_TLS,
        )
        
        logger.info(f"Email sent successfully to {to_email}: {subject}")
        return True
        
    except Exception as e:
        logger.error(f"Failed to send email to {to_email}: {e}", exc_info=True)
        return False


async def send_welcome_email(user_email: str, user_name: Optional[str] = None) -> bool:
    """Send welcome email after registration."""
    name = user_name or "User"
    subject = "Welcome to GeM Bid Aggregation Platform"
    
    html_body = f"""
    <html>
      <body>
        <h2>Welcome to GeM Bid Aggregation Platform!</h2>
        <p>Hi {name},</p>
        <p>Thank you for registering with us. Your account has been created successfully.</p>
        <p>You can now:</p>
        <ul>
          <li>Create and manage organizations</li>
          <li>Access bid management features</li>
          <li>Generate automated bid documents</li>
        </ul>
        <p>If you have any questions, feel free to contact our support team.</p>
        <p>Best regards,<br>GeM Bid Aggregation Platform Team</p>
      </body>
    </html>
    """
    
    text_body = f"""
    Welcome to GeM Bid Aggregation Platform!
    
    Hi {name},
    
    Thank you for registering with us. Your account has been created successfully.
    
    You can now:
    - Create and manage organizations
    - Access bid management features
    - Generate automated bid documents
    
    If you have any questions, feel free to contact our support team.
    
    Best regards,
    GeM Bid Aggregation Platform Team
    """
    
    return await send_email(user_email, subject, html_body, text_body)


async def send_password_reset_email(user_email: str, reset_token: str, user_name: Optional[str] = None) -> bool:
    """Send password reset email with reset link (link points to frontend so user can enter new password)."""
    name = user_name or "User"
    base_url = settings.frontend_base_url
    reset_link = f"{base_url}/reset-password?token={reset_token}"
    
    subject = "Reset Your Password - GeM Bid Aggregation Platform"
    
    html_body = f"""
    <html>
      <body>
        <h2>Password Reset Request</h2>
        <p>Hi {name},</p>
        <p>You requested to reset your password. Click the link below to reset it:</p>
        <p><a href="{reset_link}" style="background-color: #4CAF50; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Reset Password</a></p>
        <p>Or copy and paste this link in your browser:</p>
        <p>{reset_link}</p>
        <p>This link will expire in 24 hours.</p>
        <p>If you didn't request this, please ignore this email.</p>
        <p>Best regards,<br>GeM Bid Aggregation Platform Team</p>
      </body>
    </html>
    """
    
    text_body = f"""
    Password Reset Request
    
    Hi {name},
    
    You requested to reset your password. Click the link below to reset it:
    
    {reset_link}
    
    This link will expire in 24 hours.
    
    If you didn't request this, please ignore this email.
    
    Best regards,
    GeM Bid Aggregation Platform Team
    """
    
    return await send_email(user_email, subject, html_body, text_body)


async def send_verification_email(user_email: str, verification_token: str, user_name: Optional[str] = None) -> bool:
    """Send email verification link (link points to frontend)."""
    name = user_name or "User"
    base_url = settings.frontend_base_url
    verification_link = f"{base_url}/verify?token={verification_token}"
    
    subject = "Verify Your Email - GeM Bid Aggregation Platform"
    
    html_body = f"""
    <html>
      <body>
        <h2>Verify Your Email Address</h2>
        <p>Hi {name},</p>
        <p>Please verify your email address by clicking the link below:</p>
        <p><a href="{verification_link}" style="background-color: #4CAF50; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Verify Email</a></p>
        <p>Or copy and paste this link in your browser:</p>
        <p>{verification_link}</p>
        <p>If you didn't create an account, please ignore this email.</p>
        <p>Best regards,<br>GeM Bid Aggregation Platform Team</p>
      </body>
    </html>
    """
    
    text_body = f"""
    Verify Your Email Address
    
    Hi {name},
    
    Please verify your email address by clicking the link below:
    
    {verification_link}
    
    If you didn't create an account, please ignore this email.
    
    Best regards,
    GeM Bid Aggregation Platform Team
    """
    
    return await send_email(user_email, subject, html_body, text_body)
