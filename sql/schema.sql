-- CampusCare Relational Database Schema (MySQL)
-- College of Science Department - Capstone Project

CREATE DATABASE IF NOT EXISTS campuscare_db;
USE campuscare_db;

-- 1. Users Table (Role-Based Access: student, faculty, maintenance, admin, with Institutional Security Code)
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    institutional_id VARCHAR(50) NOT NULL UNIQUE,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(120) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('student', 'faculty', 'maintenance', 'admin') NOT NULL DEFAULT 'student',
    department VARCHAR(100) DEFAULT 'College of Science',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Facility Requests Table
CREATE TABLE IF NOT EXISTS facility_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    assigned_to INT NULL,
    building VARCHAR(100) NOT NULL,
    room VARCHAR(100) NOT NULL,
    specific_spot VARCHAR(150) NULL,
    category ENUM('Plumbing', 'Electrical', 'Cleanliness', 'Air Conditioning', 'Furniture', 'Equipment', 'Other') NOT NULL,
    priority ENUM('Low', 'Medium', 'Urgent') NOT NULL DEFAULT 'Medium',
    description TEXT NOT NULL,
    photo_path VARCHAR(255) NULL,
    status ENUM('Submitted', 'Under Review', 'Assigned', 'In Progress', 'Resolved') NOT NULL DEFAULT 'Submitted',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL
);

-- 3. Status History Table (Accountability, Audit Trail & Remarks / Updates)
CREATE TABLE IF NOT EXISTS status_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    request_id INT NOT NULL,
    changed_by INT NOT NULL,
    old_status VARCHAR(50) NULL,
    new_status VARCHAR(50) NOT NULL,
    remarks TEXT NULL,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (request_id) REFERENCES facility_requests(id) ON DELETE CASCADE,
    FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE CASCADE
);
