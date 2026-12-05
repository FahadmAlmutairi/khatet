-- Add CHAT_MENTION to NotificationType for @username mentions in project chat.
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'CHAT_MENTION';
