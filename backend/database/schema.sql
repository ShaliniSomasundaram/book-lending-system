-- MySQL 5.7 schema for the book lending management system.
-- Safe to run repeatedly for table creation; it does not drop existing data.

CREATE DATABASE IF NOT EXISTS book_lending
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE book_lending;

CREATE TABLE IF NOT EXISTS members (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  location VARCHAR(120) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_members_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS books (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(191) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_books_title (title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS offers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  book_id INT UNSIGNED NOT NULL,
  member_id INT UNSIGNED NOT NULL,
  location VARCHAR(120) DEFAULT NULL,
  status ENUM('available', 'lent', 'withdrawn') NOT NULL DEFAULT 'available',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  -- Needed as the referenced key for the composite lender/offer foreign key in loans.
  UNIQUE KEY uq_offers_id_member (id, member_id),
  KEY idx_offers_book_status (book_id, status),
  KEY idx_offers_member (member_id),
  CONSTRAINT fk_offers_book
    FOREIGN KEY (book_id) REFERENCES books (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_offers_member
    FOREIGN KEY (member_id) REFERENCES members (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS loans (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  offer_id INT UNSIGNED NOT NULL,
  lender_id INT UNSIGNED NOT NULL,
  borrower_id INT UNSIGNED NOT NULL,
  lent_at DATETIME NOT NULL,
  due_at DATETIME DEFAULT NULL,
  returned_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_loans_offer_lender (offer_id, lender_id),
  KEY idx_loans_offer_returned (offer_id, returned_at),
  KEY idx_loans_borrower (borrower_id),
  KEY idx_loans_lender (lender_id),
  KEY idx_loans_due_returned (due_at, returned_at),
  -- This also ensures lender_id matches the owner of the offered copy.
  CONSTRAINT fk_loans_offer_lender
    FOREIGN KEY (offer_id, lender_id) REFERENCES offers (id, member_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_loans_borrower
    FOREIGN KEY (borrower_id) REFERENCES members (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_messages (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  sent_at DATETIME DEFAULT NULL,
  author_id INT UNSIGNED DEFAULT NULL,
  raw_author VARCHAR(120) DEFAULT NULL,
  body TEXT NOT NULL,
  message_type ENUM('offer', 'request', 'loan', 'return', 'other', 'unknown')
    NOT NULL DEFAULT 'unknown',
  processing_status ENUM('pending', 'processed', 'needs_review', 'ignored')
    NOT NULL DEFAULT 'pending',
  related_book_id INT UNSIGNED DEFAULT NULL,
  related_offer_id INT UNSIGNED DEFAULT NULL,
  related_loan_id INT UNSIGNED DEFAULT NULL,
  processing_notes VARCHAR(500) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_chat_sent_at (sent_at),
  KEY idx_chat_processing (processing_status, message_type),
  KEY idx_chat_author (author_id),
  KEY idx_chat_book (related_book_id),
  KEY idx_chat_offer (related_offer_id),
  KEY idx_chat_loan (related_loan_id),
  CONSTRAINT fk_chat_author
    FOREIGN KEY (author_id) REFERENCES members (id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_chat_book
    FOREIGN KEY (related_book_id) REFERENCES books (id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_chat_offer
    FOREIGN KEY (related_offer_id) REFERENCES offers (id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_chat_loan
    FOREIGN KEY (related_loan_id) REFERENCES loans (id)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
