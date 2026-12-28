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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      feature_flags: {
        Row: {
          id: number
          name: string
          enabled: boolean
          description: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: Partial<Database["public"]["Tables"]["feature_flags"]["Row"]> & { name: string }
        Update: Partial<Database["public"]["Tables"]["feature_flags"]["Row"]>
        Relationships: []
      }
      paystack_transfer_events: {
        Row: {
          domain: string
          transfer_code: string
          reference: string | null
          event: string
          amount: number
          currency: string
          received_at: string
        }
        Insert: Omit<Database["public"]["Tables"]["paystack_transfer_events"]["Row"], "received_at">
        Update: never
        Relationships: []
      }
      paystack_deposits: {
        Row: {
          reference: string
          user_id: string
          amount_kobo: number
          domain: string
          created_at: string
          credited_at: string | null
          failed_at: string | null
        }
        Insert: {
          reference: string
          user_id: string
          amount_kobo: number
          domain: string
          created_at?: string
          credited_at?: string | null
          failed_at?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["paystack_deposits"]["Row"]>
        Relationships: [{
          foreignKeyName: "paystack_deposits_user_id_fkey"
          columns: ["user_id"]
          isOneToOne: false
          referencedRelation: "wallets"
          referencedColumns: ["user_id"]
        }]
      }
      game_sessions: {
        Row: {
          code: string
          created_at: string
          creator_id: string
          finished_at: string | null
          funding: string
          id: string
          pot_cents: number
          question_count: number
          stake_cents: number
          started_at: string | null
          status: string
          topic: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          creator_id: string
          finished_at?: string | null
          funding: string
          id?: string
          pot_cents?: number
          question_count?: number
          stake_cents: number
          started_at?: string | null
          status?: string
          topic: string
        }
        Update: {
          code?: string
          created_at?: string
          creator_id?: string
          finished_at?: string | null
          funding?: string
          id?: string
          pot_cents?: number
          question_count?: number
          stake_cents?: number
          started_at?: string | null
          status?: string
          topic?: string
        }
        Relationships: []
      }
      market_positions: {
        Row: {
          created_at: string
          id: string
          market_id: string
          option_index: number
          payout_cents: number
          stake_cents: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          market_id: string
          option_index: number
          payout_cents?: number
          stake_cents: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          market_id?: string
          option_index?: number
          payout_cents?: number
          stake_cents?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "market_positions_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      markets: {
        Row: {
          closes_at: string
          created_at: string
          created_by: string
          id: string
          options: NonNullable<Json>
          question: string
          result_index: number | null
          settled_at: string | null
          status: string
          topic: string
        }
        ComputedFields: never
        Insert: {
          closes_at: string
          created_at?: string
          created_by: string
          id?: string
          options: NonNullable<Json>
          question: string
          result_index?: number | null
          settled_at?: string | null
          status?: string
          topic: string
        }
        Update: {
          closes_at?: string
          created_at?: string
          created_by?: string
          id?: string
          options?: NonNullable<Json>
          question?: string
          result_index?: number | null
          settled_at?: string | null
          status?: string
          topic?: string
        }
        Relationships: []
      }
      predictions: {
        Row: {
          answered_at: string | null
          id: string
          multiplier: number
          payout_cents: number
          picked_index: number | null
          question_id: string
          stake_cents: number
          started_at: string
          status: string
          topic: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          id?: string
          multiplier: number
          payout_cents?: number
          picked_index?: number | null
          question_id: string
          stake_cents: number
          started_at?: string
          status?: string
          topic: string
          user_id: string
        }
        Update: {
          answered_at?: string | null
          id?: string
          multiplier?: number
          payout_cents?: number
          picked_index?: number | null
          question_id?: string
          stake_cents?: number
          started_at?: string
          status?: string
          topic?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "predictions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          topics: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          id: string
          topics?: string[]
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          topics?: string[]
        }
        Relationships: []
      }
      questions: {
        Row: {
          body: string
          retired_at: string | null
          rotation_week: string | null
          correct_index: number
          created_at: string
          difficulty: string
          id: string
          options: NonNullable<Json>
          topic: string
        }
        ComputedFields: never
        Insert: {
          body: string
          retired_at?: string | null
          rotation_week?: string | null
          correct_index: number
          created_at?: string
          difficulty?: string
          id?: string
          options: NonNullable<Json>
          topic: string
        }
        Update: {
          body?: string
          retired_at?: string | null
          rotation_week?: string | null
          correct_index?: number
          created_at?: string
          difficulty?: string
          id?: string
          options?: NonNullable<Json>
          topic?: string
        }
        Relationships: []
      }
      session_answers: {
        Row: {
          correct: boolean
          idx: number
          ms: number
          picked_index: number | null
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          correct: boolean
          idx: number
          ms: number
          picked_index?: number | null
          session_id: string
          user_id: string
        }
        Update: {
          correct?: boolean
          idx?: number
          ms?: number
          picked_index?: number | null
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_answers_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "game_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      session_invites: {
        Row: {
          created_at: string
          email: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          session_id: string
        }
        Update: {
          created_at?: string
          email?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_invites_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "game_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      session_players: {
        Row: {
          current_index: number
          finished_at: string | null
          joined_at: string
          payout_cents: number
          question_served_at: string | null
          score: number
          session_id: string
          time_ms: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          current_index?: number
          finished_at?: string | null
          joined_at?: string
          payout_cents?: number
          question_served_at?: string | null
          score?: number
          session_id: string
          time_ms?: number
          user_id: string
        }
        Update: {
          current_index?: number
          finished_at?: string | null
          joined_at?: string
          payout_cents?: number
          question_served_at?: string | null
          score?: number
          session_id?: string
          time_ms?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_players_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "game_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      session_questions: {
        Row: {
          body: string
          correct_index: number
          idx: number
          options: NonNullable<Json>
          session_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          correct_index: number
          idx: number
          options: NonNullable<Json>
          session_id: string
        }
        Update: {
          body?: string
          correct_index?: number
          idx?: number
          options?: NonNullable<Json>
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_questions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "game_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_emails: {
        Row: {
          created_at: string
          email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          kind: string
          note: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          kind: string
          note?: string | null
          user_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          kind?: string
          note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      wallets: {
        Row: {
          balance_cents: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_cents?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance_cents?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      credit_paystack: {
        Args: { p_reference: string; p_amount: number; p_domain: string }
        Returns: undefined
      }
      add_session_invite: {
        Args: { p_email: string; p_session: string }
        Returns: undefined
      }
      answer_round: { Args: { p_id: string; p_index: number }; Returns: Json }
      answer_session_question: {
        Args: { p_idx: number; p_index: number; p_session: string }
        Returns: Json
      }
      begin_session: {
        Args: { p_questions: Json; p_session: string; p_user: string }
        Returns: undefined
      }
      create_market: {
        Args: {
          p_closes: string
          p_options: Json
          p_question: string
          p_topic: string
        }
        Returns: string
      }
      create_public_room: {
        Args: { p_funding: string; p_stake: number; p_topic: string }
        Returns: string
      }
      list_player_rooms: { Args: Record<PropertyKey, never>; Returns: Json }
      refresh_quiz_topic: { Args: { p_topic: string; p_questions: Json }; Returns: number }
      create_session: {
        Args: { p_funding: string; p_stake: number; p_topic: string }
        Returns: string
      }
      deposit_funds: { Args: { p_amount: number }; Returns: number }
      ensure_account_for: { Args: { p_user: string }; Returns: undefined }
      get_leaderboard: { Args: { p_days: number }; Returns: Json }
      get_me: { Args: Record<PropertyKey, never>; Returns: Json }
      get_session_state: { Args: { p_session: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      join_session: { Args: { p_code: string }; Returns: string }
      leave_session: { Args: { p_session: string }; Returns: undefined }
      list_markets: { Args: Record<PropertyKey, never>; Returns: Json }
      list_my_sessions: { Args: Record<PropertyKey, never>; Returns: Json }
      peek_session: { Args: { p_code: string }; Returns: Json }
      place_market_stake: {
        Args: { p_index: number; p_market: string; p_stake: number }
        Returns: number
      }
      session_tick: { Args: { p_session: string }; Returns: undefined }
      settle_market: {
        Args: { p_market: string; p_result: number }
        Returns: undefined
      }
      start_round: { Args: { p_stake: number; p_topic: string }; Returns: Json }
      wallet_move: {
        Args: {
          p_amount: number
          p_kind: string
          p_note: string
          p_user: string
        }
        Returns: number
      }
      withdraw_funds: { Args: { p_amount: number }; Returns: number }
    }
    Enums: {
      app_role: "staff"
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
  public: {
    Enums: {
      app_role: ["staff"],
    },
  },
} as const
