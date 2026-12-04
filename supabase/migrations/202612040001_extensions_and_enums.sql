-- Migration 0001: Extensions and Domain Enum Types for ROADWATCH
-- Enables PostGIS for spatial queries and pgcrypto for UUID/hash utilities.

create extension if not exists postgis;
create extension if not exists pgcrypto;
set search_path to public, extensions;

do $$ begin
  create type public.damage_category as enum (
    'POTHOLE',
    'ALLIGATOR_CRACKING',
    'LONGITUDINAL_CRACK',
    'TRANSVERSE_CRACK',
    'RUTTING',
    'SURFACE_DETERIORATION',
    'FLOODING',
    'ROAD_COLLAPSE',
    'OTHER',
    'UNVERIFIABLE'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.severity_level as enum (
    'LOW',
    'MEDIUM',
    'HIGH',
    'CRITICAL'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.incident_status as enum (
    'SUBMITTED',
    'PROCESSING',
    'PENDING_AI_REVIEW',
    'PUBLISHED',
    'READY_FOR_SUBMISSION',
    'SUBMITTED_TO_AUTHORITY',
    'UNDER_REVIEW',
    'IN_PROGRESS',
    'REPAIR_CLAIMED',
    'VERIFICATION_PENDING',
    'MONITORING_30_60_90',
    'VERIFIED_RESOLVED',
    'NEEDS_MORE_EVIDENCE',
    'PARTIALLY_REPAIRED',
    'RECURRENCE',
    'DUPLICATE',
    'REJECTED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.incident_visibility as enum (
    'PUBLIC',
    'HIDDEN',
    'FLAGGED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.evidence_stage as enum (
    'INITIAL',
    'ADDITIONAL',
    'SUBMISSION_PROOF',
    'REPAIR_CLAIM',
    'CHECKPOINT_30',
    'CHECKPOINT_60',
    'CHECKPOINT_90'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.actor_type as enum (
    'SYSTEM',
    'ANONYMOUS_REPORTER',
    'COMMUNITY',
    'ADMIN'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.confirmation_type as enum (
    'STILL_DAMAGED',
    'APPEARS_REPAIRED',
    'WORSENING',
    'FLAG_INACCURATE',
    'FLAG_DUPLICATE'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.official_submission_status as enum (
    'PREPARED',
    'SUBMITTED_BY_USER',
    'EVIDENCE_RECEIVED',
    'AUTHORITY_RESPONDED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.verification_outcome as enum (
    'REPAIRED',
    'PARTIALLY_REPAIRED',
    'STILL_DAMAGED',
    'RECURRENCE',
    'UNVERIFIABLE'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.human_review_decision as enum (
    'PENDING',
    'ACCEPTED',
    'OVERRIDDEN',
    'MORE_PHOTOS_REQUESTED',
    'REJECTED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.checkpoint_status as enum (
    'SCHEDULED',
    'DUE',
    'INSPECTED_GOOD',
    'RECURRENCE_DETECTED',
    'INSUFFICIENT_EVIDENCE',
    'MISSED'
  );
exception when duplicate_object then null; end $$;
