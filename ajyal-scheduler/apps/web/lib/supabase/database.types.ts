
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "academic_terms": {
                  Row: {
                    "academic_year_id": string,"created_at": string,"ends_on": string | null,"id": string,"name": string,"school_id": string,"sort_order": number,"starts_on": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "academic_year_id": string,"created_at"?: string,"ends_on"?: string | null,"id"?: string,"name": string,"school_id"?: string,"sort_order"?: number,"starts_on"?: string | null
                  }
                  Update: {
                    "academic_year_id"?: string,"created_at"?: string,"ends_on"?: string | null,"id"?: string,"name"?: string,"school_id"?: string,"sort_order"?: number,"starts_on"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "academic_terms_academic_year_id_fkey"
      columns: ["academic_year_id"]
isOneToOne: false
      referencedRelation: "academic_years"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "academic_terms_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"academic_years": {
                  Row: {
                    "created_at": string,"ends_on": string | null,"id": string,"is_current": boolean,"is_demo": boolean,"name": string,"school_id": string,"starts_on": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_on"?: string | null,"id"?: string,"is_current"?: boolean,"is_demo"?: boolean,"name": string,"school_id"?: string,"starts_on"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"ends_on"?: string | null,"id"?: string,"is_current"?: boolean,"is_demo"?: boolean,"name"?: string,"school_id"?: string,"starts_on"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "academic_years_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor": string | null,"created_at": string,"id": number,"new_data": Json | null,"old_data": Json | null,"row_id": string | null,"school_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor"?: string | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"row_id"?: string | null,"school_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor"?: string | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"row_id"?: string | null,"school_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"class_subject_requirements": {
                  Row: {
                    "classroom_id": string,"created_at": string,"double_periods": number,"id": string,"lock_teacher": boolean,"school_id": string,"subject_id": string,"teacher_id": string | null,"updated_at": string,"weekly_periods": number
                  }
                  ComputedFields: never
                  Insert: {
                    "classroom_id": string,"created_at"?: string,"double_periods"?: number,"id"?: string,"lock_teacher"?: boolean,"school_id"?: string,"subject_id": string,"teacher_id"?: string | null,"updated_at"?: string,"weekly_periods": number
                  }
                  Update: {
                    "classroom_id"?: string,"created_at"?: string,"double_periods"?: number,"id"?: string,"lock_teacher"?: boolean,"school_id"?: string,"subject_id"?: string,"teacher_id"?: string | null,"updated_at"?: string,"weekly_periods"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_subject_requirements_classroom_id_fkey"
      columns: ["classroom_id"]
isOneToOne: false
      referencedRelation: "classrooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_subject_requirements_classroom_id_fkey"
      columns: ["classroom_id"]
isOneToOne: false
      referencedRelation: "v_classroom_load"
      referencedColumns: ["classroom_id"]
    },{
      foreignKeyName: "class_subject_requirements_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_subject_requirements_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_subject_requirements_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teachers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_subject_requirements_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "v_teacher_loads"
      referencedColumns: ["teacher_id"]
    }
                  ]
                },"classrooms": {
                  Row: {
                    "code": string,"created_at": string,"grade": number,"homeroom_teacher_id": string | null,"id": string,"name": string,"print_notes": string | null,"school_id": string,"section": string,"sort_order": number,"stage_id": string,"student_count": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"grade": number,"homeroom_teacher_id"?: string | null,"id"?: string,"name": string,"print_notes"?: string | null,"school_id"?: string,"section": string,"sort_order"?: number,"stage_id": string,"student_count"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"grade"?: number,"homeroom_teacher_id"?: string | null,"id"?: string,"name"?: string,"print_notes"?: string | null,"school_id"?: string,"section"?: string,"sort_order"?: number,"stage_id"?: string,"student_count"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "classrooms_homeroom_teacher_id_fkey"
      columns: ["homeroom_teacher_id"]
isOneToOne: false
      referencedRelation: "teachers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classrooms_homeroom_teacher_id_fkey"
      columns: ["homeroom_teacher_id"]
isOneToOne: false
      referencedRelation: "v_teacher_loads"
      referencedColumns: ["teacher_id"]
    },{
      foreignKeyName: "classrooms_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classrooms_stage_id_fkey"
      columns: ["stage_id"]
isOneToOne: false
      referencedRelation: "stages"
      referencedColumns: ["id"]
    }
                  ]
                },"duty_assignments": {
                  Row: {
                    "created_at": string,"duty_requirement_id": string,"id": string,"is_locked": boolean,"is_override": boolean,"override_reason": string | null,"school_id": string,"teacher_id": string,"version_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"duty_requirement_id": string,"id"?: string,"is_locked"?: boolean,"is_override"?: boolean,"override_reason"?: string | null,"school_id"?: string,"teacher_id": string,"version_id": string,"weekday": number
                  }
                  Update: {
                    "created_at"?: string,"duty_requirement_id"?: string,"id"?: string,"is_locked"?: boolean,"is_override"?: boolean,"override_reason"?: string | null,"school_id"?: string,"teacher_id"?: string,"version_id"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "duty_assignments_duty_requirement_id_fkey"
      columns: ["duty_requirement_id"]
isOneToOne: false
      referencedRelation: "duty_requirements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "duty_assignments_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "duty_assignments_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teachers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "duty_assignments_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "v_teacher_loads"
      referencedColumns: ["teacher_id"]
    },{
      foreignKeyName: "duty_assignments_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "schedule_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"duty_locations": {
                  Row: {
                    "group_name": string,"id": string,"is_active": boolean,"name": string,"school_id": string,"sort_order": number,"stage_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "group_name": string,"id"?: string,"is_active"?: boolean,"name": string,"school_id"?: string,"sort_order"?: number,"stage_id": string
                  }
                  Update: {
                    "group_name"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"school_id"?: string,"sort_order"?: number,"stage_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "duty_locations_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "duty_locations_stage_id_fkey"
      columns: ["stage_id"]
isOneToOne: false
      referencedRelation: "stages"
      referencedColumns: ["id"]
    }
                  ]
                },"duty_periods": {
                  Row: {
                    "end_time": string,"id": string,"kind": string,"name": string,"report_minutes_before": number,"school_id": string,"sort_order": number,"stage_id": string,"start_time": string
                  }
                  ComputedFields: never
                  Insert: {
                    "end_time": string,"id"?: string,"kind": string,"name": string,"report_minutes_before"?: number,"school_id"?: string,"sort_order"?: number,"stage_id": string,"start_time": string
                  }
                  Update: {
                    "end_time"?: string,"id"?: string,"kind"?: string,"name"?: string,"report_minutes_before"?: number,"school_id"?: string,"sort_order"?: number,"stage_id"?: string,"start_time"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "duty_periods_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "duty_periods_stage_id_fkey"
      columns: ["stage_id"]
isOneToOne: false
      referencedRelation: "stages"
      referencedColumns: ["id"]
    }
                  ]
                },"duty_requirements": {
                  Row: {
                    "duty_location_id": string,"duty_period_id": string,"eligible_teacher_ids": (string)[],"excluded_teacher_ids": (string)[],"frequency": string,"id": string,"require_free_period_after": number | null,"require_free_period_before": number | null,"school_id": string,"teachers_needed": number,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "duty_location_id": string,"duty_period_id": string,"eligible_teacher_ids"?: (string)[],"excluded_teacher_ids"?: (string)[],"frequency"?: string,"id"?: string,"require_free_period_after"?: number | null,"require_free_period_before"?: number | null,"school_id"?: string,"teachers_needed"?: number,"weekdays"?: (number)[]
                  }
                  Update: {
                    "duty_location_id"?: string,"duty_period_id"?: string,"eligible_teacher_ids"?: (string)[],"excluded_teacher_ids"?: (string)[],"frequency"?: string,"id"?: string,"require_free_period_after"?: number | null,"require_free_period_before"?: number | null,"school_id"?: string,"teachers_needed"?: number,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "duty_requirements_duty_location_id_fkey"
      columns: ["duty_location_id"]
isOneToOne: false
      referencedRelation: "duty_locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "duty_requirements_duty_period_id_fkey"
      columns: ["duty_period_id"]
isOneToOne: false
      referencedRelation: "duty_periods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "duty_requirements_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"duty_sheets": {
                  Row: {
                    "academic_term_id": string | null,"id": string,"instructions": (string)[],"school_id": string,"stage_id": string,"supervisors": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academic_term_id"?: string | null,"id"?: string,"instructions"?: (string)[],"school_id"?: string,"stage_id": string,"supervisors"?: string | null,"title": string
                  }
                  Update: {
                    "academic_term_id"?: string | null,"id"?: string,"instructions"?: (string)[],"school_id"?: string,"stage_id"?: string,"supervisors"?: string | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "duty_sheets_academic_term_id_fkey"
      columns: ["academic_term_id"]
isOneToOne: false
      referencedRelation: "academic_terms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "duty_sheets_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "duty_sheets_stage_id_fkey"
      columns: ["stage_id"]
isOneToOne: false
      referencedRelation: "stages"
      referencedColumns: ["id"]
    }
                  ]
                },"periods": {
                  Row: {
                    "end_time": string,"id": string,"kind": string,"label": string,"period_no": number | null,"school_id": string,"seq": number,"start_time": string,"timing_profile_id": string,"weekday": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "end_time": string,"id"?: string,"kind": string,"label": string,"period_no"?: number | null,"school_id"?: string,"seq": number,"start_time": string,"timing_profile_id": string,"weekday"?: number | null
                  }
                  Update: {
                    "end_time"?: string,"id"?: string,"kind"?: string,"label"?: string,"period_no"?: number | null,"school_id"?: string,"seq"?: number,"start_time"?: string,"timing_profile_id"?: string,"weekday"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "periods_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "periods_timing_profile_id_fkey"
      columns: ["timing_profile_id"]
isOneToOne: false
      referencedRelation: "timing_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "periods_timing_profile_id_fkey"
      columns: ["timing_profile_id"]
isOneToOne: false
      referencedRelation: "v_lesson_slots"
      referencedColumns: ["timing_profile_id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "code": string,"description": string | null,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description"?: string | null,"name": string
                  }
                  Update: {
                    "code"?: string,"description"?: string | null,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rooms": {
                  Row: {
                    "capacity": number | null,"created_at": string,"id": string,"is_active": boolean,"is_demo": boolean,"name": string,"room_type": string,"school_id": string,"stage_ids": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity"?: number | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_demo"?: boolean,"name": string,"room_type"?: string,"school_id"?: string,"stage_ids"?: (string)[]
                  }
                  Update: {
                    "capacity"?: number | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_demo"?: boolean,"name"?: string,"room_type"?: string,"school_id"?: string,"stage_ids"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "rooms_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"schedule_change_log": {
                  Row: {
                    "action": string,"actor": string | null,"after": Json | null,"before": Json | null,"created_at": string,"id": string,"override_reason": string | null,"school_id": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"id"?: string,"override_reason"?: string | null,"school_id"?: string,"version_id": string
                  }
                  Update: {
                    "action"?: string,"actor"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"id"?: string,"override_reason"?: string | null,"school_id"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedule_change_log_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_change_log_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "schedule_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"schedule_entries": {
                  Row: {
                    "block_id": string | null,"classroom_id": string,"created_at": string,"id": string,"is_locked": boolean,"is_override": boolean,"override_reason": string | null,"period_no": number,"room_id": string | null,"school_id": string,"subject_id": string,"teacher_id": string | null,"version_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "block_id"?: string | null,"classroom_id": string,"created_at"?: string,"id"?: string,"is_locked"?: boolean,"is_override"?: boolean,"override_reason"?: string | null,"period_no": number,"room_id"?: string | null,"school_id"?: string,"subject_id": string,"teacher_id"?: string | null,"version_id": string,"weekday": number
                  }
                  Update: {
                    "block_id"?: string | null,"classroom_id"?: string,"created_at"?: string,"id"?: string,"is_locked"?: boolean,"is_override"?: boolean,"override_reason"?: string | null,"period_no"?: number,"room_id"?: string | null,"school_id"?: string,"subject_id"?: string,"teacher_id"?: string | null,"version_id"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedule_entries_classroom_id_fkey"
      columns: ["classroom_id"]
isOneToOne: false
      referencedRelation: "classrooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_entries_classroom_id_fkey"
      columns: ["classroom_id"]
isOneToOne: false
      referencedRelation: "v_classroom_load"
      referencedColumns: ["classroom_id"]
    },{
      foreignKeyName: "schedule_entries_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_entries_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_entries_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_entries_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teachers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_entries_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "v_teacher_loads"
      referencedColumns: ["teacher_id"]
    },{
      foreignKeyName: "schedule_entries_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "schedule_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"schedule_issues": {
                  Row: {
                    "code": string,"created_at": string,"details": NonNullable<Json>,"id": string,"message": string,"run_id": string | null,"school_id": string,"severity": string,"suggestion": string | null,"version_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: string,"message": string,"run_id"?: string | null,"school_id"?: string,"severity": string,"suggestion"?: string | null,"version_id"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: string,"message"?: string,"run_id"?: string | null,"school_id"?: string,"severity"?: string,"suggestion"?: string | null,"version_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedule_issues_run_id_fkey"
      columns: ["run_id"]
isOneToOne: false
      referencedRelation: "schedule_runs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_issues_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_issues_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "schedule_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"schedule_runs": {
                  Row: {
                    "academic_year_id": string,"created_at": string,"created_by": string | null,"engine_job_id": string | null,"error": string | null,"fairness_score": number | null,"finished_at": string | null,"id": string,"input_snapshot": Json | null,"objective": number | null,"params": NonNullable<Json>,"progress": number,"progress_message": string | null,"school_id": string,"solver_stats": Json | null,"stage_ids": (string)[],"started_at": string | null,"status": string,"summary": Json | null,"version_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "academic_year_id": string,"created_at"?: string,"created_by"?: string | null,"engine_job_id"?: string | null,"error"?: string | null,"fairness_score"?: number | null,"finished_at"?: string | null,"id"?: string,"input_snapshot"?: Json | null,"objective"?: number | null,"params"?: NonNullable<Json>,"progress"?: number,"progress_message"?: string | null,"school_id"?: string,"solver_stats"?: Json | null,"stage_ids"?: (string)[],"started_at"?: string | null,"status"?: string,"summary"?: Json | null,"version_id"?: string | null
                  }
                  Update: {
                    "academic_year_id"?: string,"created_at"?: string,"created_by"?: string | null,"engine_job_id"?: string | null,"error"?: string | null,"fairness_score"?: number | null,"finished_at"?: string | null,"id"?: string,"input_snapshot"?: Json | null,"objective"?: number | null,"params"?: NonNullable<Json>,"progress"?: number,"progress_message"?: string | null,"school_id"?: string,"solver_stats"?: Json | null,"stage_ids"?: (string)[],"started_at"?: string | null,"status"?: string,"summary"?: Json | null,"version_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedule_runs_academic_year_id_fkey"
      columns: ["academic_year_id"]
isOneToOne: false
      referencedRelation: "academic_years"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_runs_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_runs_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "schedule_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"schedule_versions": {
                  Row: {
                    "academic_year_id": string,"approved_at": string | null,"approved_by": string | null,"created_at": string,"created_by": string | null,"fairness_score": number | null,"id": string,"kind": string,"metrics": Json | null,"name": string,"notes": string | null,"parent_version_id": string | null,"run_id": string | null,"school_id": string,"status": string,"updated_at": string,"valid_from": string | null,"valid_to": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "academic_year_id": string,"approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"fairness_score"?: number | null,"id"?: string,"kind"?: string,"metrics"?: Json | null,"name": string,"notes"?: string | null,"parent_version_id"?: string | null,"run_id"?: string | null,"school_id"?: string,"status"?: string,"updated_at"?: string,"valid_from"?: string | null,"valid_to"?: string | null
                  }
                  Update: {
                    "academic_year_id"?: string,"approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"fairness_score"?: number | null,"id"?: string,"kind"?: string,"metrics"?: Json | null,"name"?: string,"notes"?: string | null,"parent_version_id"?: string | null,"run_id"?: string | null,"school_id"?: string,"status"?: string,"updated_at"?: string,"valid_from"?: string | null,"valid_to"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedule_versions_academic_year_id_fkey"
      columns: ["academic_year_id"]
isOneToOne: false
      referencedRelation: "academic_years"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_versions_parent_version_id_fkey"
      columns: ["parent_version_id"]
isOneToOne: false
      referencedRelation: "schedule_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_versions_run_id_fkey"
      columns: ["run_id"]
isOneToOne: false
      referencedRelation: "schedule_runs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_versions_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"scheduling_rules": {
                  Row: {
                    "academic_year_id": string,"code": string,"description": string | null,"id": string,"is_enabled": boolean,"is_hard": boolean,"name": string,"params": NonNullable<Json>,"school_id": string,"weight": number
                  }
                  ComputedFields: never
                  Insert: {
                    "academic_year_id": string,"code": string,"description"?: string | null,"id"?: string,"is_enabled"?: boolean,"is_hard": boolean,"name": string,"params"?: NonNullable<Json>,"school_id"?: string,"weight"?: number
                  }
                  Update: {
                    "academic_year_id"?: string,"code"?: string,"description"?: string | null,"id"?: string,"is_enabled"?: boolean,"is_hard"?: boolean,"name"?: string,"params"?: NonNullable<Json>,"school_id"?: string,"weight"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "scheduling_rules_academic_year_id_fkey"
      columns: ["academic_year_id"]
isOneToOne: false
      referencedRelation: "academic_years"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scheduling_rules_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"schools": {
                  Row: {
                    "branding": NonNullable<Json>,"created_at": string,"id": string,"logo_path": string | null,"name": string,"short_name": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branding"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"logo_path"?: string | null,"name": string,"short_name"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "branding"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"logo_path"?: string | null,"name"?: string,"short_name"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"stage_days": {
                  Row: {
                    "id": string,"is_active": boolean,"school_id": string,"stage_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"is_active"?: boolean,"school_id"?: string,"stage_id": string,"weekday": number
                  }
                  Update: {
                    "id"?: string,"is_active"?: boolean,"school_id"?: string,"stage_id"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "stage_days_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stage_days_stage_id_fkey"
      columns: ["stage_id"]
isOneToOne: false
      referencedRelation: "stages"
      referencedColumns: ["id"]
    }
                  ]
                },"stages": {
                  Row: {
                    "academic_year_id": string,"code": string,"color": string,"created_at": string,"id": string,"is_active": boolean,"name": string,"school_id": string,"sort_order": number,"transition_minutes": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academic_year_id": string,"code": string,"color"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"school_id"?: string,"sort_order"?: number,"transition_minutes"?: number,"updated_at"?: string
                  }
                  Update: {
                    "academic_year_id"?: string,"code"?: string,"color"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"school_id"?: string,"sort_order"?: number,"transition_minutes"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stages_academic_year_id_fkey"
      columns: ["academic_year_id"]
isOneToOne: false
      referencedRelation: "academic_years"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stages_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"subjects": {
                  Row: {
                    "allow_last_period": boolean,"code": string,"color": string,"created_at": string,"default_weekly_periods": number,"display_tag": string | null,"double_periods_per_week": number,"id": string,"max_per_day": number,"name": string,"notes": string | null,"required_room_type": string | null,"school_id": string,"specialization": string | null,"stage_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_last_period"?: boolean,"code": string,"color"?: string,"created_at"?: string,"default_weekly_periods"?: number,"display_tag"?: string | null,"double_periods_per_week"?: number,"id"?: string,"max_per_day"?: number,"name": string,"notes"?: string | null,"required_room_type"?: string | null,"school_id"?: string,"specialization"?: string | null,"stage_id": string,"updated_at"?: string
                  }
                  Update: {
                    "allow_last_period"?: boolean,"code"?: string,"color"?: string,"created_at"?: string,"default_weekly_periods"?: number,"display_tag"?: string | null,"double_periods_per_week"?: number,"id"?: string,"max_per_day"?: number,"name"?: string,"notes"?: string | null,"required_room_type"?: string | null,"school_id"?: string,"specialization"?: string | null,"stage_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subjects_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subjects_stage_id_fkey"
      columns: ["stage_id"]
isOneToOne: false
      referencedRelation: "stages"
      referencedColumns: ["id"]
    }
                  ]
                },"teacher_availability": {
                  Row: {
                    "created_at": string,"end_time": string,"id": string,"is_hard": boolean,"reason": string | null,"school_id": string,"start_time": string,"teacher_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"end_time": string,"id"?: string,"is_hard"?: boolean,"reason"?: string | null,"school_id"?: string,"start_time": string,"teacher_id": string,"weekday": number
                  }
                  Update: {
                    "created_at"?: string,"end_time"?: string,"id"?: string,"is_hard"?: boolean,"reason"?: string | null,"school_id"?: string,"start_time"?: string,"teacher_id"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "teacher_availability_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_availability_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teachers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_availability_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "v_teacher_loads"
      referencedColumns: ["teacher_id"]
    }
                  ]
                },"teacher_preferences": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"school_id": string,"teacher_id": string,"value": NonNullable<Json>,"weight": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"school_id"?: string,"teacher_id": string,"value"?: NonNullable<Json>,"weight"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"school_id"?: string,"teacher_id"?: string,"value"?: NonNullable<Json>,"weight"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "teacher_preferences_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_preferences_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teachers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_preferences_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "v_teacher_loads"
      referencedColumns: ["teacher_id"]
    }
                  ]
                },"teacher_stage_assignments": {
                  Row: {
                    "created_at": string,"id": string,"school_id": string,"stage_id": string,"teacher_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"school_id"?: string,"stage_id": string,"teacher_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"school_id"?: string,"stage_id"?: string,"teacher_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "teacher_stage_assignments_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_stage_assignments_stage_id_fkey"
      columns: ["stage_id"]
isOneToOne: false
      referencedRelation: "stages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_stage_assignments_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teachers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_stage_assignments_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "v_teacher_loads"
      referencedColumns: ["teacher_id"]
    }
                  ]
                },"teacher_subjects": {
                  Row: {
                    "id": string,"priority": number,"school_id": string,"subject_id": string,"teacher_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"priority"?: number,"school_id"?: string,"subject_id": string,"teacher_id": string
                  }
                  Update: {
                    "id"?: string,"priority"?: number,"school_id"?: string,"subject_id"?: string,"teacher_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "teacher_subjects_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_subjects_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_subjects_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teachers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_subjects_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "v_teacher_loads"
      referencedColumns: ["teacher_id"]
    }
                  ]
                },"teachers": {
                  Row: {
                    "allow_overload": boolean,"can_do_duty": boolean,"created_at": string,"daily_max": number,"daily_min": number,"duty_stage_override_id": string | null,"employee_code": string,"full_name": string,"id": string,"is_active": boolean,"is_demo": boolean,"max_duties_per_week": number,"notes": string | null,"school_id": string,"short_name": string | null,"specialization": string | null,"updated_at": string,"weekly_load_max": number,"weekly_load_target": number,"workdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_overload"?: boolean,"can_do_duty"?: boolean,"created_at"?: string,"daily_max"?: number,"daily_min"?: number,"duty_stage_override_id"?: string | null,"employee_code": string,"full_name": string,"id"?: string,"is_active"?: boolean,"is_demo"?: boolean,"max_duties_per_week"?: number,"notes"?: string | null,"school_id"?: string,"short_name"?: string | null,"specialization"?: string | null,"updated_at"?: string,"weekly_load_max"?: number,"weekly_load_target"?: number,"workdays"?: (number)[]
                  }
                  Update: {
                    "allow_overload"?: boolean,"can_do_duty"?: boolean,"created_at"?: string,"daily_max"?: number,"daily_min"?: number,"duty_stage_override_id"?: string | null,"employee_code"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"is_demo"?: boolean,"max_duties_per_week"?: number,"notes"?: string | null,"school_id"?: string,"short_name"?: string | null,"specialization"?: string | null,"updated_at"?: string,"weekly_load_max"?: number,"weekly_load_target"?: number,"workdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "teachers_duty_stage_override_id_fkey"
      columns: ["duty_stage_override_id"]
isOneToOne: false
      referencedRelation: "stages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teachers_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"timing_profiles": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"is_default": boolean,"name": string,"school_id": string,"stage_id": string,"valid_from": string | null,"valid_to": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"name": string,"school_id"?: string,"stage_id": string,"valid_from"?: string | null,"valid_to"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"name"?: string,"school_id"?: string,"stage_id"?: string,"valid_from"?: string | null,"valid_to"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "timing_profiles_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "timing_profiles_stage_id_fkey"
      columns: ["stage_id"]
isOneToOne: false
      referencedRelation: "stages"
      referencedColumns: ["id"]
    }
                  ]
                },"user_permissions": {
                  Row: {
                    "created_at": string,"granted": boolean,"id": string,"permission": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"granted"?: boolean,"id"?: string,"permission": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"granted"?: boolean,"id"?: string,"permission"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_permissions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_profiles": {
                  Row: {
                    "created_at": string,"full_name": string,"id": string,"is_active": boolean,"role_code": string,"school_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name"?: string,"id": string,"is_active"?: boolean,"role_code"?: string,"school_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"role_code"?: string,"school_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_profiles_role_code_fkey"
      columns: ["role_code"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "user_profiles_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "v_classroom_load": {
                  Row: {
                    "available_slots": number | null,"classroom_id": string,"name": string,"required_periods": number | null,"school_id": string,"stage_id": string,"unassigned_periods": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "classrooms_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classrooms_stage_id_fkey"
      columns: ["stage_id"]
isOneToOne: false
      referencedRelation: "stages"
      referencedColumns: ["id"]
    }
                  ]
                },"v_lesson_slots": {
                  Row: {
                    "end_time": string,"is_default": boolean,"period_no": number | null,"profile_name": string,"seq": number,"stage_id": string,"start_time": string,"timing_profile_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "timing_profiles_stage_id_fkey"
      columns: ["stage_id"]
isOneToOne: false
      referencedRelation: "stages"
      referencedColumns: ["id"]
    }
                  ]
                },"v_teacher_loads": {
                  Row: {
                    "assigned_periods": number | null,"diff_from_target": number | null,"full_name": string,"school_id": string,"stage_count": number | null,"stage_ids": (string)[] | null,"teacher_id": string,"weekly_load_max": number,"weekly_load_target": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "teachers_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "apply_default_requirements":
{ Args: { "p_classroom"?: string,"p_stage": string }; Returns: number
                           },
"apply_schedule_change":
{ Args: { "p_action"?: string,"p_dry_run"?: boolean,"p_ops": Json,"p_reason"?: string,"p_version": string }; Returns: Json
                           },
"approve_version":
{ Args: { "p_version": string }; Returns: Json
                           },
"copy_version":
{ Args: { "p_kind"?: string,"p_name": string,"p_notes"?: string,"p_version": string }; Returns: string
                           },
"create_academic_year":
{ Args: { "p_copy_from"?: string,"p_ends": string,"p_make_current"?: boolean,"p_name": string,"p_starts": string }; Returns: string
                           },
"dashboard_stats":
{ Args: { "p_year": string }; Returns: Json
                           },
"delete_demo_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"import_data":
{ Args: { "p": Json }; Returns: Json
                           },
"log_export":
{ Args: { "p_details": Json,"p_version": string }; Returns: undefined
                           },
"my_profile":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"replace_periods":
{ Args: { "p_profile": string,"p_rows": Json }; Returns: number
                           },
"save_run_result":
{ Args: { "p": Json,"p_run": string }; Returns: Json
                           },
"save_teacher":
{ Args: { "p": Json }; Returns: string
                           },
"set_current_year":
{ Args: { "p_year": string }; Returns: undefined
                           },
"version_conflicts":
{ Args: { "p_version": string }; Returns: {
              "classroom_id": string,"code": string,"entry_ids": (string)[],"message": string,"overridden": boolean,"room_id": string,"teacher_id": string
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
