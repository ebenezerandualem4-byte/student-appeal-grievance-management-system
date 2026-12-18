
import { describe, expect, it } from 'vitest';
import {
  validateLoginForm,
  validateRegisterForm,
} from './auth';

describe('validateLoginForm', () => {
  it('accepts valid login details', () => {
    const errors = validateLoginForm({
      email: 'student@dbu.edu.et',
      password: 'Password123!',
    });

    expect(errors).toEqual({});
  });

  it('requires an email address', () => {
    const errors = validateLoginForm({
      email: ' ',
      password: 'Password123!',
    });

    expect(errors.email).toBe('Email address is required.');
  });

  it('rejects an invalid email address', () => {
    const errors = validateLoginForm({
      email: 'invalid-email',
      password: 'Password123!',
    });

    expect(errors.email).toBe('Please enter a valid email address.');
  });

  it('requires a password', () => {
    const errors = validateLoginForm({
      email: 'student@dbu.edu.et',
      password: '',
    });

    expect(errors.password).toBe('Password is required.');
  });
});

describe('validateRegisterForm', () => {
  const validRegistration = {
    studentIdNumber: 'DBU12345',
    fullName: 'Abebe Kebede',
    email: 'student@dbu.edu.et',
    departmentId: 'DEP123',
    password: 'Password123!',
    confirmPassword: 'Password123!',
  };

  it('accepts valid registration details', () => {
    expect(validateRegisterForm(validRegistration)).toEqual({});
  });

  it('requires a student ID', () => {
    const errors = validateRegisterForm({
      ...validRegistration,
      studentIdNumber: '',
    });

    expect(errors.studentIdNumber).toBe('Student ID number is required.');
  });

  it('requires a full name', () => {
    const errors = validateRegisterForm({
      ...validRegistration,
      fullName: '',
    });

    expect(errors.fullName).toBe('Full name is required.');
  });

  it('requires a university email address', () => {
    const errors = validateRegisterForm({
      ...validRegistration,
      email: 'student@gmail.com',
    });

    expect(errors.email).toBe(
      'Your email must use the @dbu.edu.et domain.',
    );
  });

  it('requires a department', () => {
    const errors = validateRegisterForm({
      ...validRegistration,
      departmentId: '',
    });

    expect(errors.departmentId).toBe(
      'Please select your department.',
    );
  });

  it('rejects passwords that do not match', () => {
    const errors = validateRegisterForm({
      ...validRegistration,
      confirmPassword: 'Different123!',
    });

    expect(errors.confirmPassword).toBe('Passwords do not match.');
  });
});
