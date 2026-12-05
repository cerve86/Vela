export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      activities: {
        Row: {
          avg_cadence: number | null
          avg_hr: number | null
          avg_speed_mps: number | null
          avg_watts: number | null
          calories: number | null
          client_id: string
          created_at: string
          distance_m: number | null
          elapsed_sec: number
          elevation_gain_m: number | null
          external_id: string
          id: string
          local_date: string
          max_hr: number | null
          max_watts: number | null
          moving_sec: number
          name: string
          polyline: string | null
          raw: Json | null
          session_id: string | null
          source: string
          sport_type: string
          started_at: string
          suffer_score: number | null
          weighted_watts: number | null
        }
        Insert: {
          avg_cadence?: number | null
          avg_hr?: number | null
          avg_speed_mps?: number | null
          avg_watts?: number | null
          calories?: number | null
          client_id: string
          created_at?: string
          distance_m?: number | null
          elapsed_sec: number
          elevation_gain_m?: number | null
          external_id: string
          id?: string
          local_date: string
          max_hr?: number | null
          max_watts?: number | null
          moving_sec: number
          name: string
          polyline?: string | null
          raw?: Json | null
          session_id?: string | null
          source: string
          sport_type: string
          started_at: string
          suffer_score?: number | null
          weighted_watts?: number | null
        }
        Update: {
          avg_cadence?: number | null
          avg_hr?: number | null
          avg_speed_mps?: number | null
          avg_watts?: number | null
          calories?: number | null
          client_id?: string
          created_at?: string
          distance_m?: number | null
          elapsed_sec?: number
          elevation_gain_m?: number | null
          external_id?: string
          id?: string
          local_date?: string
          max_hr?: number | null
          max_watts?: number | null
          moving_sec?: number
          name?: string
          polyline?: string | null
          raw?: Json | null
          session_id?: string | null
          source?: string
          sport_type?: string
          started_at?: string
          suffer_score?: number | null
          weighted_watts?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "activities_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      api_keys: {
        Row: {
          coach_id: string
          created_at: string
          expires_at: string | null
          id: string
          key_hash: string
          last_used_at: string | null
          name: string
          prefix: string
          revoked_at: string | null
        }
        Insert: {
          coach_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          key_hash: string
          last_used_at?: string | null
          name: string
          prefix: string
          revoked_at?: string | null
        }
        Update: {
          coach_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          key_hash?: string
          last_used_at?: string | null
          name?: string
          prefix?: string
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
        ]
      }
      assignments: {
        Row: {
          client_id: string
          coach_id: string
          created_at: string
          deload_decisions: Json
          first_day: string | null
          gate_overrides: string[]
          id: string
          program_id: string
          start_date: string
          status: string
        }
        Insert: {
          client_id: string
          coach_id: string
          created_at?: string
          deload_decisions?: Json
          first_day?: string | null
          gate_overrides?: string[]
          id?: string
          program_id: string
          start_date: string
          status?: string
        }
        Update: {
          client_id?: string
          coach_id?: string
          created_at?: string
          deload_decisions?: Json
          first_day?: string | null
          gate_overrides?: string[]
          id?: string
          program_id?: string
          start_date?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          entity: string
          entity_id: string | null
          id: number
          occurred_at: string
          via: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          entity: string
          entity_id?: string | null
          id?: number
          occurred_at?: string
          via?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          entity?: string
          entity_id?: string | null
          id?: number
          occurred_at?: string
          via?: string
        }
        Relationships: []
      }
      calendar_tokens: {
        Row: {
          client_id: string
          created_at: string
          profile_id: string
          revoked_at: string | null
          token: string
        }
        Insert: {
          client_id: string
          created_at?: string
          profile_id: string
          revoked_at?: string | null
          token: string
        }
        Update: {
          client_id?: string
          created_at?: string
          profile_id?: string
          revoked_at?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_tokens_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_participants: {
        Row: {
          challenge_id: string
          client_id: string
          coach_id: string
          joined_at: string
        }
        Insert: {
          challenge_id: string
          client_id: string
          coach_id: string
          joined_at?: string
        }
        Update: {
          challenge_id?: string
          client_id?: string
          coach_id?: string
          joined_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_participants_challenge_id_coach_id_fkey"
            columns: ["challenge_id", "coach_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id", "coach_id"]
          },
          {
            foreignKeyName: "challenge_participants_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          coach_id: string
          created_at: string
          id: string
          metric: Database["public"]["Enums"]["challenge_metric"]
          name: string
          program_id: string | null
          starts_on: string
          summary: string | null
          weekly_target: number
          weeks: number
        }
        Insert: {
          coach_id: string
          created_at?: string
          id?: string
          metric?: Database["public"]["Enums"]["challenge_metric"]
          name: string
          program_id?: string | null
          starts_on?: string
          summary?: string | null
          weekly_target: number
          weeks: number
        }
        Update: {
          coach_id?: string
          created_at?: string
          id?: string
          metric?: Database["public"]["Enums"]["challenge_metric"]
          name?: string
          program_id?: string | null
          starts_on?: string
          summary?: string | null
          weekly_target?: number
          weeks?: number
        }
        Relationships: [
          {
            foreignKeyName: "challenges_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      client_exercise_priority: {
        Row: {
          client_id: string
          exercise_id: string
          level: string
        }
        Insert: {
          client_id: string
          exercise_id: string
          level: string
        }
        Update: {
          client_id?: string
          exercise_id?: string
          level?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_exercise_priority_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_exercise_priority_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      client_invites: {
        Row: {
          accepted_at: string | null
          client_id: string
          coach_id: string
          created_at: string
          email: string
          expires_at: string
          id: string
          revoked_at: string | null
          token: string | null
          token_hash: string | null
        }
        Insert: {
          accepted_at?: string | null
          client_id: string
          coach_id: string
          created_at?: string
          email: string
          expires_at: string
          id?: string
          revoked_at?: string | null
          token?: string | null
          token_hash?: string | null
        }
        Update: {
          accepted_at?: string | null
          client_id?: string
          coach_id?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          revoked_at?: string | null
          token?: string | null
          token_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_invites_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_invites_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
        ]
      }
      client_plans: {
        Row: {
          body: string
          client_id: string
          coach_id: string
          created_at: string
          id: string
          updated_at: string
          via: string
          week_start: string
        }
        Insert: {
          body: string
          client_id: string
          coach_id: string
          created_at?: string
          id?: string
          updated_at?: string
          via?: string
          week_start: string
        }
        Update: {
          body?: string
          client_id?: string
          coach_id?: string
          created_at?: string
          id?: string
          updated_at?: string
          via?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_plans_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_plans_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          breastfeeding: boolean
          calorie_tracking: boolean
          cleared_gates: string[]
          coach_id: string
          condition: string | null
          created_at: string
          date_of_birth: string | null
          delivery_type: Database["public"]["Enums"]["delivery_type"]
          email: string
          first_name_hint: string | null
          goal: string | null
          height_cm: number | null
          id: string
          last_name_hint: string | null
          max_hr: number | null
          onboarded_at: string | null
          pain_thresholds: Json
          pf_gate: boolean
          power_level: number | null
          profile_id: string | null
          restrictive_pattern: boolean
          sex: string | null
          started_on: string
          status: Database["public"]["Enums"]["client_status"]
          threshold_hr: number | null
          threshold_pace_s_per_km: number | null
          updated_at: string
          weeks_postpartum: number | null
        }
        Insert: {
          breastfeeding?: boolean
          calorie_tracking?: boolean
          cleared_gates?: string[]
          coach_id: string
          condition?: string | null
          created_at?: string
          date_of_birth?: string | null
          delivery_type?: Database["public"]["Enums"]["delivery_type"]
          email: string
          first_name_hint?: string | null
          goal?: string | null
          height_cm?: number | null
          id?: string
          last_name_hint?: string | null
          max_hr?: number | null
          onboarded_at?: string | null
          pain_thresholds?: Json
          pf_gate?: boolean
          power_level?: number | null
          profile_id?: string | null
          restrictive_pattern?: boolean
          sex?: string | null
          started_on?: string
          status?: Database["public"]["Enums"]["client_status"]
          threshold_hr?: number | null
          threshold_pace_s_per_km?: number | null
          updated_at?: string
          weeks_postpartum?: number | null
        }
        Update: {
          breastfeeding?: boolean
          calorie_tracking?: boolean
          cleared_gates?: string[]
          coach_id?: string
          condition?: string | null
          created_at?: string
          date_of_birth?: string | null
          delivery_type?: Database["public"]["Enums"]["delivery_type"]
          email?: string
          first_name_hint?: string | null
          goal?: string | null
          height_cm?: number | null
          id?: string
          last_name_hint?: string | null
          max_hr?: number | null
          onboarded_at?: string | null
          pain_thresholds?: Json
          pf_gate?: boolean
          power_level?: number | null
          profile_id?: string | null
          restrictive_pattern?: boolean
          sex?: string | null
          started_on?: string
          status?: Database["public"]["Enums"]["client_status"]
          threshold_hr?: number | null
          threshold_pace_s_per_km?: number | null
          updated_at?: string
          weeks_postpartum?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_flags: {
        Row: {
          client_id: string
          coach_id: string
          created_at: string
          detail: string
          id: string
          kind: string
          notified_at: string | null
          resolution: string | null
          resolved_at: string | null
          session_id: string | null
        }
        Insert: {
          client_id: string
          coach_id: string
          created_at?: string
          detail: string
          id?: string
          kind: string
          notified_at?: string | null
          resolution?: string | null
          resolved_at?: string | null
          session_id?: string | null
        }
        Update: {
          client_id?: string
          coach_id?: string
          created_at?: string
          detail?: string
          id?: string
          kind?: string
          notified_at?: string | null
          resolution?: string | null
          resolved_at?: string | null
          session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coach_flags_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_flags_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_flags_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      coaches: {
        Row: {
          created_at: string
          id: string
          practice_name: string
        }
        Insert: {
          created_at?: string
          id: string
          practice_name: string
        }
        Update: {
          created_at?: string
          id?: string
          practice_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "coaches_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      companion_movement_profiles: {
        Row: {
          assessed_at: string
          client_id: string
          created_at: string
          focus: string | null
          id: string
          scores: Json
        }
        Insert: {
          assessed_at?: string
          client_id: string
          created_at?: string
          focus?: string | null
          id?: string
          scores: Json
        }
        Update: {
          assessed_at?: string
          client_id?: string
          created_at?: string
          focus?: string | null
          id?: string
          scores?: Json
        }
        Relationships: [
          {
            foreignKeyName: "companion_movement_profiles_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      companion_nutrition_shares: {
        Row: {
          client_id: string
          created_at: string
          energy: string
          id: string
          iron: string
          periods_flag: boolean
          vitamin_d: string
        }
        Insert: {
          client_id: string
          created_at?: string
          energy: string
          id?: string
          iron: string
          periods_flag?: boolean
          vitamin_d: string
        }
        Update: {
          client_id?: string
          created_at?: string
          energy?: string
          id?: string
          iron?: string
          periods_flag?: boolean
          vitamin_d?: string
        }
        Relationships: [
          {
            foreignKeyName: "companion_nutrition_shares_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      companion_profiles: {
        Row: {
          client_id: string
          intervals_icu_id: string | null
          intervals_push: boolean
          intervals_sync_again: boolean
          intervals_sync_error: string | null
          intervals_sync_lock: string | null
          intervals_synced_at: string | null
          race_date: string | null
          race_name: string | null
          updated_at: string
          weight_kg: number | null
        }
        Insert: {
          client_id: string
          intervals_icu_id?: string | null
          intervals_push?: boolean
          intervals_sync_again?: boolean
          intervals_sync_error?: string | null
          intervals_sync_lock?: string | null
          intervals_synced_at?: string | null
          race_date?: string | null
          race_name?: string | null
          updated_at?: string
          weight_kg?: number | null
        }
        Update: {
          client_id?: string
          intervals_icu_id?: string | null
          intervals_push?: boolean
          intervals_sync_again?: boolean
          intervals_sync_error?: string | null
          intervals_sync_lock?: string | null
          intervals_synced_at?: string | null
          race_date?: string | null
          race_name?: string | null
          updated_at?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "companion_profiles_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      companion_readiness: {
        Row: {
          client_id: string
          created_at: string
          energy: number | null
          hrv: number | null
          id: string
          last_session: number | null
          legs: number | null
          log_date: string
          rhr: number | null
          sleep: number | null
          verdict: string | null
        }
        Insert: {
          client_id: string
          created_at?: string
          energy?: number | null
          hrv?: number | null
          id?: string
          last_session?: number | null
          legs?: number | null
          log_date?: string
          rhr?: number | null
          sleep?: number | null
          verdict?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          energy?: number | null
          hrv?: number | null
          id?: string
          last_session?: number | null
          legs?: number | null
          log_date?: string
          rhr?: number | null
          sleep?: number | null
          verdict?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "companion_readiness_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      companion_resources: {
        Row: {
          active: boolean
          audience: string
          blurb: string | null
          coach_id: string
          created_at: string
          id: string
          image_url: string | null
          link_url: string | null
          sort: number
          title: string
        }
        Insert: {
          active?: boolean
          audience?: string
          blurb?: string | null
          coach_id: string
          created_at?: string
          id?: string
          image_url?: string | null
          link_url?: string | null
          sort?: number
          title: string
        }
        Update: {
          active?: boolean
          audience?: string
          blurb?: string | null
          coach_id?: string
          created_at?: string
          id?: string
          image_url?: string | null
          link_url?: string | null
          sort?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "companion_resources_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
        ]
      }
      companion_routes: {
        Row: {
          active: boolean
          coach_id: string
          created_at: string
          description: string | null
          distance_km: number | null
          id: string
          map_url: string | null
          name: string
          sort: number
          start_point: string | null
          strava_url: string | null
          terrain: string | null
        }
        Insert: {
          active?: boolean
          coach_id: string
          created_at?: string
          description?: string | null
          distance_km?: number | null
          id?: string
          map_url?: string | null
          name: string
          sort?: number
          start_point?: string | null
          strava_url?: string | null
          terrain?: string | null
        }
        Update: {
          active?: boolean
          coach_id?: string
          created_at?: string
          description?: string | null
          distance_km?: number | null
          id?: string
          map_url?: string | null
          name?: string
          sort?: number
          start_point?: string | null
          strava_url?: string | null
          terrain?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "companion_routes_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
        ]
      }
      consents: {
        Row: {
          client_id: string
          granted_at: string
          id: string
          policy_version: string
          revoked_at: string | null
          type: Database["public"]["Enums"]["consent_type"]
        }
        Insert: {
          client_id: string
          granted_at?: string
          id?: string
          policy_version: string
          revoked_at?: string | null
          type: Database["public"]["Enums"]["consent_type"]
        }
        Update: {
          client_id?: string
          granted_at?: string
          id?: string
          policy_version?: string
          revoked_at?: string | null
          type?: Database["public"]["Enums"]["consent_type"]
        }
        Relationships: [
          {
            foreignKeyName: "consents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      cycle_context: {
        Row: {
          client_id: string
          status: string
          updated_at: string
        }
        Insert: {
          client_id: string
          status: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cycle_context_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_reads: {
        Row: {
          client_id: string
          created_at: string
          id: string
          read_on: string
          read_window: Database["public"]["Enums"]["read_window"]
          readiness: number
          symptom: string
        }
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          read_on: string
          read_window: Database["public"]["Enums"]["read_window"]
          readiness: number
          symptom?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          read_on?: string
          read_window?: Database["public"]["Enums"]["read_window"]
          readiness?: number
          symptom?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_reads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      evidence_refs: {
        Row: {
          authors: string | null
          coach_id: string
          created_at: string
          id: string
          note: string | null
          source: string | null
          title: string
          topic: string
          url: string | null
          year: number | null
        }
        Insert: {
          authors?: string | null
          coach_id: string
          created_at?: string
          id?: string
          note?: string | null
          source?: string | null
          title: string
          topic: string
          url?: string | null
          year?: number | null
        }
        Update: {
          authors?: string | null
          coach_id?: string
          created_at?: string
          id?: string
          note?: string | null
          source?: string | null
          title?: string
          topic?: string
          url?: string | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "evidence_refs_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_domains: {
        Row: {
          coach_id: string
          code: string
          name: string
          purpose: string | null
          sort: number
        }
        Insert: {
          coach_id: string
          code: string
          name: string
          purpose?: string | null
          sort?: number
        }
        Update: {
          coach_id?: string
          code?: string
          name?: string
          purpose?: string | null
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "exercise_domains_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          archived_at: string | null
          block_items: Json
          category: Database["public"]["Enums"]["exercise_category"]
          coach_id: string | null
          code: string | null
          created_at: string
          cues: string[]
          domain: string | null
          dose: string | null
          equipment: string
          gates: string[]
          id: string
          kind: string
          ladder: string[]
          load_rule: string | null
          movement_type: string | null
          muscle_groups: string[]
          name: string
          notes: string | null
          phases: string[]
          regression: string | null
          selected: boolean
          updated_at: string
          video_path: string | null
          video_source: string | null
          video_url: string | null
          watch_for: string | null
          why: string | null
        }
        Insert: {
          archived_at?: string | null
          block_items?: Json
          category?: Database["public"]["Enums"]["exercise_category"]
          coach_id?: string | null
          code?: string | null
          created_at?: string
          cues?: string[]
          domain?: string | null
          dose?: string | null
          equipment?: string
          gates?: string[]
          id?: string
          kind?: string
          ladder?: string[]
          load_rule?: string | null
          movement_type?: string | null
          muscle_groups?: string[]
          name: string
          notes?: string | null
          phases?: string[]
          regression?: string | null
          selected?: boolean
          updated_at?: string
          video_path?: string | null
          video_source?: string | null
          video_url?: string | null
          watch_for?: string | null
          why?: string | null
        }
        Update: {
          archived_at?: string | null
          block_items?: Json
          category?: Database["public"]["Enums"]["exercise_category"]
          coach_id?: string | null
          code?: string | null
          created_at?: string
          cues?: string[]
          domain?: string | null
          dose?: string | null
          equipment?: string
          gates?: string[]
          id?: string
          kind?: string
          ladder?: string[]
          load_rule?: string | null
          movement_type?: string | null
          muscle_groups?: string[]
          name?: string
          notes?: string | null
          phases?: string[]
          regression?: string | null
          selected?: boolean
          updated_at?: string
          video_path?: string | null
          video_source?: string | null
          video_url?: string | null
          watch_for?: string | null
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercises_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
        ]
      }
      food_logs: {
        Row: {
          carbs_g: number
          client_id: string
          created_at: string
          description: string
          fat_g: number
          food_id: string | null
          id: string
          kcal: number
          logged_on: string
          meal: Database["public"]["Enums"]["meal_slot"]
          protein_g: number
          quantity_g: number | null
          source: Database["public"]["Enums"]["food_log_source"]
        }
        Insert: {
          carbs_g?: number
          client_id: string
          created_at?: string
          description: string
          fat_g?: number
          food_id?: string | null
          id?: string
          kcal: number
          logged_on: string
          meal: Database["public"]["Enums"]["meal_slot"]
          protein_g?: number
          quantity_g?: number | null
          source: Database["public"]["Enums"]["food_log_source"]
        }
        Update: {
          carbs_g?: number
          client_id?: string
          created_at?: string
          description?: string
          fat_g?: number
          food_id?: string | null
          id?: string
          kcal?: number
          logged_on?: string
          meal?: Database["public"]["Enums"]["meal_slot"]
          protein_g?: number
          quantity_g?: number | null
          source?: Database["public"]["Enums"]["food_log_source"]
        }
        Relationships: [
          {
            foreignKeyName: "food_logs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "food_logs_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
        ]
      }
      food_portions: {
        Row: {
          food_id: string
          gram_weight: number
          id: string
          label: string
          seq: number
        }
        Insert: {
          food_id: string
          gram_weight: number
          id?: string
          label: string
          seq?: number
        }
        Update: {
          food_id?: string
          gram_weight?: number
          id?: string
          label?: string
          seq?: number
        }
        Relationships: [
          {
            foreignKeyName: "food_portions_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
        ]
      }
      foods: {
        Row: {
          aliases: string[]
          barcode: string | null
          brand: string | null
          carbs_100g: number
          coach_id: string | null
          created_at: string
          fat_100g: number
          food_group: string | null
          id: string
          kcal_100g: number
          name: string
          ndb_no: string | null
          protein_100g: number
          rank_boost: number
          search: unknown
          serving_g: number | null
          serving_name: string | null
          source: Database["public"]["Enums"]["food_source"]
        }
        Insert: {
          aliases?: string[]
          barcode?: string | null
          brand?: string | null
          carbs_100g?: number
          coach_id?: string | null
          created_at?: string
          fat_100g?: number
          food_group?: string | null
          id?: string
          kcal_100g: number
          name: string
          ndb_no?: string | null
          protein_100g?: number
          rank_boost?: number
          search?: unknown
          serving_g?: number | null
          serving_name?: string | null
          source: Database["public"]["Enums"]["food_source"]
        }
        Update: {
          aliases?: string[]
          barcode?: string | null
          brand?: string | null
          carbs_100g?: number
          coach_id?: string | null
          created_at?: string
          fat_100g?: number
          food_group?: string | null
          id?: string
          kcal_100g?: number
          name?: string
          ndb_no?: string | null
          protein_100g?: number
          rank_boost?: number
          search?: unknown
          serving_g?: number | null
          serving_name?: string | null
          source?: Database["public"]["Enums"]["food_source"]
        }
        Relationships: [
          {
            foreignKeyName: "foods_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
        ]
      }
      fuel_cards: {
        Row: {
          coach_id: string
          detail: Json
          evidence: string | null
          face: Json
          key: string
          kind: string
          published: boolean
          sort: number
          tag: string | null
          title: string
          updated_at: string
          why: string | null
        }
        Insert: {
          coach_id: string
          detail?: Json
          evidence?: string | null
          face?: Json
          key: string
          kind: string
          published?: boolean
          sort?: number
          tag?: string | null
          title: string
          updated_at?: string
          why?: string | null
        }
        Update: {
          coach_id?: string
          detail?: Json
          evidence?: string | null
          face?: Json
          key?: string
          kind?: string
          published?: boolean
          sort?: number
          tag?: string | null
          title?: string
          updated_at?: string
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fuel_cards_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
        ]
      }
      intervals_events: {
        Row: {
          client_id: string
          event_date: string
          icu_athlete_id: string
          icu_event_id: number | null
          session_id: string
          signature: string
          synced_at: string
        }
        Insert: {
          client_id: string
          event_date: string
          icu_athlete_id: string
          icu_event_id?: number | null
          session_id: string
          signature: string
          synced_at?: string
        }
        Update: {
          client_id?: string
          event_date?: string
          icu_athlete_id?: string
          icu_event_id?: number | null
          session_id?: string
          signature?: string
          synced_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "intervals_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          client_id: string
          created_at: string
          id: string
          read_at: string | null
          sender: Database["public"]["Enums"]["user_role"]
          session_id: string | null
          via: string
        }
        Insert: {
          body: string
          client_id: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender: Database["public"]["Enums"]["user_role"]
          session_id?: string | null
          via?: string
        }
        Update: {
          body?: string
          client_id?: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender?: Database["public"]["Enums"]["user_role"]
          session_id?: string | null
          via?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      metrics: {
        Row: {
          client_id: string
          created_at: string
          external_id: string | null
          id: string
          recorded_at: string
          source: Database["public"]["Enums"]["metric_source"]
          type: Database["public"]["Enums"]["metric_type"]
          value: number
        }
        Insert: {
          client_id: string
          created_at?: string
          external_id?: string | null
          id?: string
          recorded_at: string
          source?: Database["public"]["Enums"]["metric_source"]
          type: Database["public"]["Enums"]["metric_type"]
          value: number
        }
        Update: {
          client_id?: string
          created_at?: string
          external_id?: string | null
          id?: string
          recorded_at?: string
          source?: Database["public"]["Enums"]["metric_source"]
          type?: Database["public"]["Enums"]["metric_type"]
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "metrics_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      move_requests: {
        Row: {
          client_id: string
          created_at: string
          decided_at: string | null
          from_date: string
          id: string
          note: string | null
          session_id: string
          status: string
          to_date: string
        }
        Insert: {
          client_id: string
          created_at?: string
          decided_at?: string | null
          from_date: string
          id?: string
          note?: string | null
          session_id: string
          status?: string
          to_date: string
        }
        Update: {
          client_id?: string
          created_at?: string
          decided_at?: string | null
          from_date?: string
          id?: string
          note?: string | null
          session_id?: string
          status?: string
          to_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "move_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "move_requests_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_targets: {
        Row: {
          carbs_g: number
          client_id: string
          coach_id: string
          created_at: string
          effective_from: string
          fat_g: number
          id: string
          kcal: number
          note: string | null
          protein_g: number
        }
        Insert: {
          carbs_g: number
          client_id: string
          coach_id: string
          created_at?: string
          effective_from: string
          fat_g: number
          id?: string
          kcal: number
          note?: string | null
          protein_g: number
        }
        Update: {
          carbs_g?: number
          client_id?: string
          coach_id?: string
          created_at?: string
          effective_from?: string
          fat_g?: number
          id?: string
          kcal?: number
          note?: string | null
          protein_g?: number
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_targets_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nutrition_targets_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
        ]
      }
      period_starts: {
        Row: {
          client_id: string
          created_at: string
          id: string
          started_on: string
        }
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          started_on: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          started_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "period_starts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      power_level_log: {
        Row: {
          client_id: string
          created_at: string
          id: string
          level: number
          note: string | null
          set_by: string
        }
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          level: number
          note?: string | null
          set_by: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          level?: number
          note?: string | null
          set_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "power_level_log_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          contact_channel: string
          created_at: string
          first_name: string
          id: string
          last_name: string
          locale: string
          role: Database["public"]["Enums"]["user_role"]
          timezone: string
          updated_at: string
          whatsapp_url: string | null
        }
        Insert: {
          avatar_path?: string | null
          contact_channel?: string
          created_at?: string
          first_name: string
          id: string
          last_name: string
          locale?: string
          role: Database["public"]["Enums"]["user_role"]
          timezone?: string
          updated_at?: string
          whatsapp_url?: string | null
        }
        Update: {
          avatar_path?: string | null
          contact_channel?: string
          created_at?: string
          first_name?: string
          id?: string
          last_name?: string
          locale?: string
          role?: Database["public"]["Enums"]["user_role"]
          timezone?: string
          updated_at?: string
          whatsapp_url?: string | null
        }
        Relationships: []
      }
      program_days: {
        Row: {
          day_no: number
          discipline: string
          fuel_type: string | null
          heat_finish: boolean
          id: string
          notes: string | null
          program_id: string
          title: string
          watch_steps: string | null
          week_no: number
        }
        Insert: {
          day_no: number
          discipline?: string
          fuel_type?: string | null
          heat_finish?: boolean
          id?: string
          notes?: string | null
          program_id: string
          title: string
          watch_steps?: string | null
          week_no: number
        }
        Update: {
          day_no?: number
          discipline?: string
          fuel_type?: string | null
          heat_finish?: boolean
          id?: string
          notes?: string | null
          program_id?: string
          title?: string
          watch_steps?: string | null
          week_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "program_days_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      program_items: {
        Row: {
          block: string
          exercise_id: string
          id: string
          notes: string | null
          order_index: number
          program_day_id: string
          reps: string
          rest_sec: number
          sets: number
          target_load_kg: number | null
          target_rpe: number | null
          tempo: string | null
        }
        Insert: {
          block?: string
          exercise_id: string
          id?: string
          notes?: string | null
          order_index?: number
          program_day_id: string
          reps?: string
          rest_sec?: number
          sets?: number
          target_load_kg?: number | null
          target_rpe?: number | null
          tempo?: string | null
        }
        Update: {
          block?: string
          exercise_id?: string
          id?: string
          notes?: string | null
          order_index?: number
          program_day_id?: string
          reps?: string
          rest_sec?: number
          sets?: number
          target_load_kg?: number | null
          target_rpe?: number | null
          tempo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "program_items_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_items_program_day_id_fkey"
            columns: ["program_day_id"]
            isOneToOne: false
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
        ]
      }
      programs: {
        Row: {
          archived_at: string | null
          body: string | null
          coach_id: string
          created_at: string
          deload_weeks: number[]
          description: string | null
          duration_weeks: number
          id: string
          is_template: boolean
          kind: string
          name: string
          phase: string | null
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          body?: string | null
          coach_id: string
          created_at?: string
          deload_weeks?: number[]
          description?: string | null
          duration_weeks?: number
          id?: string
          is_template?: boolean
          kind?: string
          name: string
          phase?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          body?: string | null
          coach_id?: string
          created_at?: string
          deload_weeks?: number[]
          description?: string | null
          duration_weeks?: number
          id?: string
          is_template?: boolean
          kind?: string
          name?: string
          phase?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "programs_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          acute_symptom: string | null
          adjusted_note: string | null
          adjusted_to: string | null
          assignment_id: string | null
          client_id: string
          client_notes: string | null
          coach_feedback: string | null
          completed_at: string | null
          completion: string | null
          created_at: string
          discipline: string
          done_item_ids: string[]
          duration_sec: number | null
          fuel_barrier: string | null
          fuel_enough: string | null
          fuel_followed: string | null
          fuel_gut: number | null
          id: string
          logged_via: string
          moved_at: string | null
          original_date: string | null
          pain_after: number | null
          pain_before: number | null
          pain_location: string | null
          pf_flag: boolean | null
          program_day_id: string | null
          readiness_before: number | null
          scheduled_date: string
          session_rpe: number | null
          sets_done: number | null
          sets_planned: number | null
          started_at: string | null
          status: Database["public"]["Enums"]["session_status"]
          title: string
          updated_at: string
        }
        Insert: {
          acute_symptom?: string | null
          adjusted_note?: string | null
          adjusted_to?: string | null
          assignment_id?: string | null
          client_id: string
          client_notes?: string | null
          coach_feedback?: string | null
          completed_at?: string | null
          completion?: string | null
          created_at?: string
          discipline?: string
          done_item_ids?: string[]
          duration_sec?: number | null
          fuel_barrier?: string | null
          fuel_enough?: string | null
          fuel_followed?: string | null
          fuel_gut?: number | null
          id?: string
          logged_via?: string
          moved_at?: string | null
          original_date?: string | null
          pain_after?: number | null
          pain_before?: number | null
          pain_location?: string | null
          pf_flag?: boolean | null
          program_day_id?: string | null
          readiness_before?: number | null
          scheduled_date: string
          session_rpe?: number | null
          sets_done?: number | null
          sets_planned?: number | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["session_status"]
          title: string
          updated_at?: string
        }
        Update: {
          acute_symptom?: string | null
          adjusted_note?: string | null
          adjusted_to?: string | null
          assignment_id?: string | null
          client_id?: string
          client_notes?: string | null
          coach_feedback?: string | null
          completed_at?: string | null
          completion?: string | null
          created_at?: string
          discipline?: string
          done_item_ids?: string[]
          duration_sec?: number | null
          fuel_barrier?: string | null
          fuel_enough?: string | null
          fuel_followed?: string | null
          fuel_gut?: number | null
          id?: string
          logged_via?: string
          moved_at?: string | null
          original_date?: string | null
          pain_after?: number | null
          pain_before?: number | null
          pain_location?: string | null
          pf_flag?: boolean | null
          program_day_id?: string | null
          readiness_before?: number | null
          scheduled_date?: string
          session_rpe?: number | null
          sets_done?: number | null
          sets_planned?: number | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["session_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessions_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "block_progress"
            referencedColumns: ["assignment_id"]
          },
          {
            foreignKeyName: "sessions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_program_day_id_fkey"
            columns: ["program_day_id"]
            isOneToOne: false
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
        ]
      }
      strava_links: {
        Row: {
          athlete_id: number
          athlete_name: string | null
          client_id: string
          connected_at: string
          last_error: string | null
          last_synced_at: string | null
          profile_id: string
        }
        Insert: {
          athlete_id: number
          athlete_name?: string | null
          client_id: string
          connected_at?: string
          last_error?: string | null
          last_synced_at?: string | null
          profile_id: string
        }
        Update: {
          athlete_id?: number
          athlete_name?: string | null
          client_id?: string
          connected_at?: string
          last_error?: string | null
          last_synced_at?: string | null
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "strava_links_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      strava_tokens: {
        Row: {
          access_token: string
          client_id: string
          expires_at: string
          refresh_token: string
          scope: string
        }
        Insert: {
          access_token: string
          client_id: string
          expires_at: string
          refresh_token: string
          scope?: string
        }
        Update: {
          access_token?: string
          client_id?: string
          expires_at?: string
          refresh_token?: string
          scope?: string
        }
        Relationships: [
          {
            foreignKeyName: "strava_tokens_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      wellness_checks: {
        Row: {
          client_id: string
          created_at: string
          fatigue: number
          id: string
          sleep: number
          soreness: number
          stress: number
          week_start: string
        }
        Insert: {
          client_id: string
          created_at?: string
          fatigue: number
          id?: string
          sleep: number
          soreness: number
          stress: number
          week_start: string
        }
        Update: {
          client_id?: string
          created_at?: string
          fatigue?: number
          id?: string
          sleep?: number
          soreness?: number
          stress?: number
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "wellness_checks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      block_progress: {
        Row: {
          assignment_id: string | null
          client_id: string | null
          created_at: string | null
          done: number | null
          duration_weeks: number | null
          first_day: string | null
          moved: number | null
          planned: number | null
          program_id: string | null
          program_kind: string | null
          program_name: string | null
          start_date: string | null
          status: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assignments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_my_invite: { Args: { p_move?: boolean }; Returns: string }
      assign_program: {
        Args: {
          p_client_id: string
          p_program_id: string
          p_start_date: string
        }
        Returns: string
      }
      challenge_board: {
        Args: { p_challenge: string }
        Returns: {
          client_id: string
          done: number
          name: string
          target: number
        }[]
      }
      challenge_standing: {
        Args: { p_challenge: string }
        Returns: {
          group_target: number
          group_total: number
          mine: number
          participants: number
        }[]
      }
      challenge_weeks: {
        Args: { p_challenge: string }
        Returns: {
          target: number
          total: number
          week_no: number
        }[]
      }
      client_data_export: {
        Args: { p_client: string; p_profile: string }
        Returns: Json
      }
      client_freshness: {
        Args: { p_client: string; p_today?: string }
        Returns: {
          acute: number
          chronic: number
          history_days: number
          monotony: number
          ratio: number
          sessions7: number
          strain: number
          unmeasured7: number
        }[]
      }
      companion_my_strength: {
        Args: never
        Returns: {
          cues: string[]
          domain: string
          dose: string
          movement: string
          tag: string
          video_url: string
          why: string
        }[]
      }
      companion_session_movements: {
        Args: { p_session_ids: string[] }
        Returns: {
          block: string
          cues: string[]
          domain: string
          exercise_name: string
          notes: string
          order_index: number
          reps: string
          session_id: string
          sets: number
          tempo: string
          video_url: string
          why: string
        }[]
      }
      create_client_invite: {
        Args: {
          p_breastfeeding?: boolean
          p_condition?: string
          p_delivery_type?: Database["public"]["Enums"]["delivery_type"]
          p_email: string
          p_first_name: string
          p_goal?: string
          p_last_name: string
          p_weeks_postpartum?: number
        }
        Returns: {
          client_id: string
          invite_id: string
          token: string
        }[]
      }
      decide_deload: {
        Args: { p_assignment: string; p_choice: string; p_week: number }
        Returns: number
      }
      decide_move_request: {
        Args: { p_accept: boolean; p_session: string; p_to?: string }
        Returns: undefined
      }
      delete_my_account: { Args: never; Returns: undefined }
      ensure_calendar_token: { Args: { p_rotate?: boolean }; Returns: string }
      export_client_data: { Args: { p_client_id: string }; Returns: Json }
      export_my_data: { Args: never; Returns: Json }
      get_session_plan: {
        Args: { p_session_id: string }
        Returns: {
          block: string
          block_items: Json
          category: string
          cues: string[]
          exercise_id: string
          exercise_name: string
          gate_open: boolean
          gates: string[]
          item_id: string
          kind: string
          ladder: string[]
          notes: string
          regression: string
          reps: string
          rest_sec: number
          sets: number
          target_load_kg: number
          target_rpe: number
          tempo: string
          video_url: string
          watch_for: string
          why: string
        }[]
      }
      get_session_plans: {
        Args: { p_session_ids: string[] }
        Returns: {
          block: string
          exercise_name: string
          item_id: string
          notes: string
          reps: string
          rest_sec: number
          session_id: string
          sets: number
          target_load_kg: number
          target_rpe: number
          tempo: string
        }[]
      }
      has_cycle_consent: { Args: { p_client: string }; Returns: boolean }
      has_health_consent: { Args: { p_client: string }; Returns: boolean }
      hidden_fuel_cards: { Args: never; Returns: string[] }
      import_health_metrics: { Args: { p_samples: Json }; Returns: number }
      intervals_sync_claim: { Args: { p_client_id: string }; Returns: boolean }
      intervals_sync_release: {
        Args: { p_client_id: string; p_error?: string; p_ok: boolean }
        Returns: boolean
      }
      is_client_of_coach: { Args: { p_coach: string }; Returns: boolean }
      is_coach_of: { Args: { target_client: string }; Returns: boolean }
      is_the_client: { Args: { target_client: string }; Returns: boolean }
      join_words: { Args: { p: string[] }; Returns: string }
      mark_onboarded: { Args: never; Returns: string }
      move_session: {
        Args: { p_ripple?: boolean; p_session: string; p_to: string }
        Returns: number
      }
      nutrition_days: {
        Args: { p_client: string; p_from: string; p_to: string }
        Returns: {
          carbs_g: number
          day: string
          entries: number
          fat_g: number
          kcal: number
          protein_g: number
          target_kcal: number
          target_protein_g: number
        }[]
      }
      nutrition_target_on: {
        Args: { p_client: string; p_on: string }
        Returns: {
          carbs_g: number
          client_id: string
          coach_id: string
          created_at: string
          effective_from: string
          fat_g: number
          id: string
          kcal: number
          note: string | null
          protein_g: number
        }
        SetofOptions: {
          from: "*"
          to: "nutrition_targets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      raise_deload_checks: { Args: never; Returns: number }
      record_consent: {
        Args: {
          p_types: Database["public"]["Enums"]["consent_type"][]
          p_version: string
        }
        Returns: undefined
      }
      request_session_move: {
        Args: { p_note?: string; p_session: string; p_to: string }
        Returns: string
      }
      search_foods: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          aliases: string[]
          barcode: string | null
          brand: string | null
          carbs_100g: number
          coach_id: string | null
          created_at: string
          fat_100g: number
          food_group: string | null
          id: string
          kcal_100g: number
          name: string
          ndb_no: string | null
          protein_100g: number
          rank_boost: number
          search: unknown
          serving_g: number | null
          serving_name: string | null
          source: Database["public"]["Enums"]["food_source"]
        }[]
        SetofOptions: {
          from: "*"
          to: "foods"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      session_loads: {
        Args: { p_client: string; p_from: string; p_to: string }
        Returns: {
          basis: string
          day: string
          intensity: number
          load: number
          minutes: number
          session_id: string
        }[]
      }
      set_gate_override: {
        Args: { p_assignment: string; p_gate: string; p_on: boolean }
        Returns: undefined
      }
      set_power_level: {
        Args: { p_client: string; p_level: number; p_note?: string }
        Returns: undefined
      }
      shift_sessions: {
        Args: { p_ripple: boolean; p_session: string; p_to: string }
        Returns: number
      }
      sync_program_sessions: { Args: { p_program_id: string }; Returns: number }
      unassign_program: {
        Args: { p_assignment_id: string }
        Returns: undefined
      }
      withdraw_move_request: { Args: { p_session: string }; Returns: undefined }
    }
    Enums: {
      challenge_metric: "sessions_completed" | "fuel_days"
      client_status: "invited" | "active" | "paused" | "archived"
      consent_type:
        | "tos"
        | "privacy"
        | "health_data_processing"
        | "cycle_context"
      delivery_type:
        | "vaginal"
        | "assisted_vaginal"
        | "caesarean"
        | "not_applicable"
      exercise_category:
        | "pelvic_floor"
        | "strength"
        | "plyometric"
        | "running"
        | "mobility"
      food_log_source: "barcode" | "search" | "custom" | "quick"
      food_source: "off" | "custom" | "usda"
      meal_slot: "breakfast" | "lunch" | "dinner" | "snack"
      metric_source: "manual" | "healthkit" | "coach"
      metric_type:
        | "weight_kg"
        | "body_fat_pct"
        | "waist_cm"
        | "resting_hr"
        | "hrv_ms"
        | "bp_systolic"
        | "bp_diastolic"
        | "spo2_pct"
        | "sleep_min"
        | "steps"
        | "vo2max"
        | "active_energy_kcal"
        | "exercise_min"
        | "sleep_deep_min"
        | "sleep_rem_min"
        | "sleep_core_min"
        | "sleep_awake_min"
        | "cardio_load"
        | "respiratory_rate"
      read_window: "morning" | "midday" | "evening"
      session_status: "scheduled" | "in_progress" | "completed" | "skipped"
      user_role: "coach" | "client"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      challenge_metric: ["sessions_completed", "fuel_days"],
      client_status: ["invited", "active", "paused", "archived"],
      consent_type: [
        "tos",
        "privacy",
        "health_data_processing",
        "cycle_context",
      ],
      delivery_type: [
        "vaginal",
        "assisted_vaginal",
        "caesarean",
        "not_applicable",
      ],
      exercise_category: [
        "pelvic_floor",
        "strength",
        "plyometric",
        "running",
        "mobility",
      ],
      food_log_source: ["barcode", "search", "custom", "quick"],
      food_source: ["off", "custom", "usda"],
      meal_slot: ["breakfast", "lunch", "dinner", "snack"],
      metric_source: ["manual", "healthkit", "coach"],
      metric_type: [
        "weight_kg",
        "body_fat_pct",
        "waist_cm",
        "resting_hr",
        "hrv_ms",
        "bp_systolic",
        "bp_diastolic",
        "spo2_pct",
        "sleep_min",
        "steps",
        "vo2max",
        "active_energy_kcal",
        "exercise_min",
        "sleep_deep_min",
        "sleep_rem_min",
        "sleep_core_min",
        "sleep_awake_min",
        "cardio_load",
        "respiratory_rate",
      ],
      read_window: ["morning", "midday", "evening"],
      session_status: ["scheduled", "in_progress", "completed", "skipped"],
      user_role: ["coach", "client"],
    },
  },
} as const

