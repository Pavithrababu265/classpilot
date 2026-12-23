export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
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
      academies: {
        Row: {
          address: string | null
          created_at: string
          currency: string
          email: string | null
          id: string
          is_active: boolean
          name: string
          phone: string | null
          slug: string
          timezone: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          currency?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
          slug: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          currency?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
          slug?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      attendance: {
        Row: {
          academy_id: string
          attendance_date: string
          batch_id: string
          created_at: string
          id: string
          notes: string | null
          status: string
          student_id: string
          updated_at: string
        }
        Insert: {
          academy_id: string
          attendance_date: string
          batch_id: string
          created_at?: string
          id?: string
          notes?: string | null
          status: string
          student_id: string
          updated_at?: string
        }
        Update: {
          academy_id?: string
          attendance_date?: string
          batch_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          status?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_batch_fk"
            columns: ["batch_id", "academy_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id", "academy_id"]
          },
          {
            foreignKeyName: "attendance_student_fk"
            columns: ["student_id", "academy_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id", "academy_id"]
          },
        ]
      }
      batches: {
        Row: {
          academy_id: string
          code: string
          course_id: string
          created_at: string
          end_date: string | null
          id: string
          max_capacity: number
          name: string
          room: string | null
          start_date: string | null
          status: string
          timing: string | null
          trainer_id: string | null
          updated_at: string
        }
        Insert: {
          academy_id: string
          code: string
          course_id: string
          created_at?: string
          end_date?: string | null
          id?: string
          max_capacity?: number
          name: string
          room?: string | null
          start_date?: string | null
          status?: string
          timing?: string | null
          trainer_id?: string | null
          updated_at?: string
        }
        Update: {
          academy_id?: string
          code?: string
          course_id?: string
          created_at?: string
          end_date?: string | null
          id?: string
          max_capacity?: number
          name?: string
          room?: string | null
          start_date?: string | null
          status?: string
          timing?: string | null
          trainer_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "batches_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "batches_course_fk"
            columns: ["course_id", "academy_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id", "academy_id"]
          },
          {
            foreignKeyName: "batches_trainer_fk"
            columns: ["trainer_id", "academy_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id", "academy_id"]
          },
        ]
      }
      courses: {
        Row: {
          academy_id: string
          base_fee: number
          code: string | null
          created_at: string
          description: string | null
          duration_weeks: number | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          academy_id: string
          base_fee?: number
          code?: string | null
          created_at?: string
          description?: string | null
          duration_weeks?: number | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          academy_id?: string
          base_fee?: number
          code?: string | null
          created_at?: string
          description?: string | null
          duration_weeks?: number | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_results: {
        Row: {
          academy_id: string
          created_at: string
          exam_id: string
          id: string
          marks_obtained: number
          remarks: string | null
          student_id: string
          updated_at: string
        }
        Insert: {
          academy_id: string
          created_at?: string
          exam_id: string
          id?: string
          marks_obtained: number
          remarks?: string | null
          student_id: string
          updated_at?: string
        }
        Update: {
          academy_id?: string
          created_at?: string
          exam_id?: string
          id?: string
          marks_obtained?: number
          remarks?: string | null
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_results_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_results_exam_fk"
            columns: ["exam_id", "academy_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id", "academy_id"]
          },
          {
            foreignKeyName: "exam_results_student_fk"
            columns: ["student_id", "academy_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id", "academy_id"]
          },
        ]
      }
      exams: {
        Row: {
          academy_id: string
          batch_id: string | null
          course_id: string | null
          created_at: string
          exam_date: string
          id: string
          max_marks: number
          passing_marks: number
          title: string
          updated_at: string
        }
        Insert: {
          academy_id: string
          batch_id?: string | null
          course_id?: string | null
          created_at?: string
          exam_date: string
          id?: string
          max_marks?: number
          passing_marks?: number
          title: string
          updated_at?: string
        }
        Update: {
          academy_id?: string
          batch_id?: string | null
          course_id?: string | null
          created_at?: string
          exam_date?: string
          id?: string
          max_marks?: number
          passing_marks?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exams_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exams_batch_fk"
            columns: ["batch_id", "academy_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id", "academy_id"]
          },
          {
            foreignKeyName: "exams_course_fk"
            columns: ["course_id", "academy_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id", "academy_id"]
          },
        ]
      }
      fees: {
        Row: {
          academy_id: string
          amount_due: number
          amount_paid: number
          course_id: string | null
          created_at: string
          due_date: string
          id: string
          notes: string | null
          paid_at: string | null
          payment_method: string | null
          status: string
          student_id: string
          updated_at: string
        }
        Insert: {
          academy_id: string
          amount_due: number
          amount_paid?: number
          course_id?: string | null
          created_at?: string
          due_date: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          payment_method?: string | null
          status?: string
          student_id: string
          updated_at?: string
        }
        Update: {
          academy_id?: string
          amount_due?: number
          amount_paid?: number
          course_id?: string | null
          created_at?: string
          due_date?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          payment_method?: string | null
          status?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fees_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fees_course_fk"
            columns: ["course_id", "academy_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id", "academy_id"]
          },
          {
            foreignKeyName: "fees_student_fk"
            columns: ["student_id", "academy_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id", "academy_id"]
          },
        ]
      }
      profiles: {
        Row: {
          academy_id: string
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          phone: string | null
          role: string
          updated_at: string
        }
        Insert: {
          academy_id: string
          created_at?: string
          email: string
          full_name: string
          id: string
          is_active?: boolean
          phone?: string | null
          role?: string
          updated_at?: string
        }
        Update: {
          academy_id?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          phone?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          academy_id: string
          address: string | null
          admission_number: string | null
          created_at: string
          current_grade: string | null
          date_of_birth: string | null
          email: string | null
          enrolled_at: string
          full_name: string
          gender: string | null
          id: string
          parent_name: string | null
          parent_phone: string | null
          phone: string | null
          primary_batch_id: string | null
          school_name: string | null
          status: string
          updated_at: string
        }
        Insert: {
          academy_id: string
          address?: string | null
          admission_number?: string | null
          created_at?: string
          current_grade?: string | null
          date_of_birth?: string | null
          email?: string | null
          enrolled_at?: string
          full_name: string
          gender?: string | null
          id?: string
          parent_name?: string | null
          parent_phone?: string | null
          phone?: string | null
          primary_batch_id?: string | null
          school_name?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          academy_id?: string
          address?: string | null
          admission_number?: string | null
          created_at?: string
          current_grade?: string | null
          date_of_birth?: string | null
          email?: string | null
          enrolled_at?: string
          full_name?: string
          gender?: string | null
          id?: string
          parent_name?: string | null
          parent_phone?: string | null
          phone?: string | null
          primary_batch_id?: string | null
          school_name?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "students_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_batch_fk"
            columns: ["primary_batch_id", "academy_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id", "academy_id"]
          },
        ]
      }
      trainers: {
        Row: {
          academy_id: string
          created_at: string
          email: string | null
          full_name: string
          id: string
          phone: string | null
          specialization: string | null
          status: string
          updated_at: string
        }
        Insert: {
          academy_id: string
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          phone?: string | null
          specialization?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          academy_id?: string
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          phone?: string | null
          specialization?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainers_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_user_academy_id: { Args: never; Returns: string }
      is_academy_admin: {
        Args: { target_academy_id: string }
        Returns: boolean
      }
      is_academy_member: {
        Args: { target_academy_id: string }
        Returns: boolean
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

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
    Enums: {},
  },
} as const
