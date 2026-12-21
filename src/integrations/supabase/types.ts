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
  public: {
    Tables: {
      bookings: {
        Row: {
          booking_for_other: boolean
          check_in: string
          check_out: string
          created_at: string
          guest_email: string
          guest_first_name: string | null
          guest_last_name: string | null
          guest_name: string
          guest_phone: string | null
          guest_whatsapp: string | null
          guests: number
          hotel_id: string
          id: string
          room_id: string | null
          special_requests: string | null
          status: string
          total_amount: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_for_other?: boolean
          check_in: string
          check_out: string
          created_at?: string
          guest_email: string
          guest_first_name?: string | null
          guest_last_name?: string | null
          guest_name: string
          guest_phone?: string | null
          guest_whatsapp?: string | null
          guests?: number
          hotel_id: string
          id?: string
          room_id?: string | null
          special_requests?: string | null
          status?: string
          total_amount?: number
          user_id?: string | null
        }
        Update: {
          booking_for_other?: boolean
          check_in?: string
          check_out?: string
          created_at?: string
          guest_email?: string
          guest_first_name?: string | null
          guest_last_name?: string | null
          guest_name?: string
          guest_phone?: string | null
          guest_whatsapp?: string | null
          guests?: number
          hotel_id?: string
          id?: string
          room_id?: string | null
          special_requests?: string | null
          status?: string
          total_amount?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_hotel_id_fkey"
            columns: ["hotel_id"]
            isOneToOne: false
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      hotels: {
        Row: {
          address: string | null
          approved: boolean
          city: string
          created_at: string
          description: string | null
          hero_featured: boolean
          hero_order: number | null
          id: string
          image_url: string | null
          latitude: number | null
          longitude: number | null
          name: string
          owner_id: string | null
          paused: boolean
          pay_at_hotel: boolean
          province: string | null
          rating: number | null
          status: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          approved?: boolean
          city: string
          created_at?: string
          description?: string | null
          hero_featured?: boolean
          hero_order?: number | null
          id?: string
          image_url?: string | null
          latitude?: number | null
          longitude?: number | null
          name: string
          owner_id?: string | null
          paused?: boolean
          pay_at_hotel?: boolean
          province?: string | null
          rating?: number | null
          status?: string
        }
        Update: {
          address?: string | null
          approved?: boolean
          city?: string
          created_at?: string
          description?: string | null
          hero_featured?: boolean
          hero_order?: number | null
          id?: string
          image_url?: string | null
          latitude?: number | null
          longitude?: number | null
          name?: string
          owner_id?: string | null
          paused?: boolean
          pay_at_hotel?: boolean
          province?: string | null
          rating?: number | null
          status?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          booking_id: string | null
          created_at: string
          hotel_id: string | null
          id: string
          message: string
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          hotel_id?: string | null
          id?: string
          message: string
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          hotel_id?: string | null
          id?: string
          message?: string
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_hotel_id_fkey"
            columns: ["hotel_id"]
            isOneToOne: false
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_verifications: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          phone: string
          salt: string
          send_status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          phone: string
          salt: string
          send_status?: string
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          phone?: string
          salt?: string
          send_status?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_status: string
          avatar_path: string | null
          created_at: string | null
          email: string | null
          first_name: string | null
          full_name: string | null
          id: string
          last_name: string | null
          phone: string | null
          phone_verified_at: string | null
          role: string
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          avatar_path?: string | null
          created_at?: string | null
          email?: string | null
          first_name?: string | null
          full_name?: string | null
          id: string
          last_name?: string | null
          phone?: string | null
          phone_verified_at?: string | null
          role?: string
        }
        Update: {
          account_status?: string
          avatar_path?: string | null
          created_at?: string | null
          email?: string | null
          first_name?: string | null
          full_name?: string | null
          id?: string
          last_name?: string | null
          phone?: string | null
          phone_verified_at?: string | null
          role?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      role_invites: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          hotel_id: string | null
          invited_by: string | null
          role: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          hotel_id?: string | null
          invited_by?: string | null
          role?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          hotel_id?: string | null
          invited_by?: string | null
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_invites_hotel_id_fkey"
            columns: ["hotel_id"]
            isOneToOne: false
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          amenities: string[]
          capacity: number
          created_at: string
          description: string | null
          hotel_id: string
          id: string
          images: string[]
          name: string
          price_per_night: number
        }
        ComputedFields: never
        Insert: {
          amenities?: string[]
          capacity?: number
          created_at?: string
          description?: string | null
          hotel_id: string
          id?: string
          images?: string[]
          name: string
          price_per_night?: number
        }
        Update: {
          amenities?: string[]
          capacity?: number
          created_at?: string
          description?: string | null
          hotel_id?: string
          id?: string
          images?: string[]
          name?: string
          price_per_night?: number
        }
        Relationships: [
          {
            foreignKeyName: "rooms_hotel_id_fkey"
            columns: ["hotel_id"]
            isOneToOne: false
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      room_blocks: {
        Row: {
          block_type: string
          check_in: string
          check_out: string
          created_at: string
          created_by: string | null
          guest_name: string | null
          hotel_id: string
          id: string
          notes: string | null
          room_id: string
        }
        Insert: {
          block_type?: string
          check_in: string
          check_out: string
          created_at?: string
          created_by?: string | null
          guest_name?: string | null
          hotel_id: string
          id?: string
          notes?: string | null
          room_id: string
        }
        Update: {
          block_type?: string
          check_in?: string
          check_out?: string
          created_at?: string
          created_by?: string | null
          guest_name?: string | null
          hotel_id?: string
          id?: string
          notes?: string | null
          room_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_blocks_hotel_id_fkey"
            columns: ["hotel_id"]
            isOneToOne: false
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_blocks_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      site_views: {
        Row: {
          created_at: string
          id: number
          page_key: string | null
          page_kind: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          page_key?: string | null
          page_kind: string
          session_id: string
        }
        Update: {
          created_at?: string
          id?: never
          page_key?: string | null
          page_kind?: string
          session_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_role_invite: {
        Args: { p_email: string; p_user: string }
        Returns: undefined
      }
      assign_hotel_manager: {
        Args: { p_email?: string; p_hotel_id: string; p_user_id?: string }
        Returns: Json
      }
      create_booking: {
        Args: {
          p_check_in: string
          p_check_out: string
          p_guest_email: string
          p_guest_name: string
          p_guests: number
          p_room_id: string
          p_special_requests: string
        }
        Returns: {
          booking_for_other: boolean
          check_in: string
          check_out: string
          created_at: string
          guest_email: string
          guest_first_name: string | null
          guest_last_name: string | null
          guest_name: string
          guest_phone: string | null
          guest_whatsapp: string | null
          guests: number
          hotel_id: string
          id: string
          room_id: string | null
          special_requests: string | null
          status: string
          total_amount: number
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_booking_for_guest: {
        Args: {
          p_booking_for_other: boolean
          p_check_in: string
          p_check_out: string
          p_guest_email: string
          p_guest_first_name: string
          p_guest_last_name: string
          p_guest_phone: string
          p_guest_whatsapp: string
          p_guests: number
          p_room_id: string
          p_special_requests?: string
        }
        Returns: {
          booking_for_other: boolean
          check_in: string
          check_out: string
          created_at: string
          guest_email: string
          guest_first_name: string | null
          guest_last_name: string | null
          guest_name: string
          guest_phone: string | null
          guest_whatsapp: string | null
          guests: number
          hotel_id: string
          id: string
          room_id: string | null
          special_requests: string | null
          status: string
          total_amount: number
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_room_block: {
        Args: {
          p_room_id: string
          p_check_in: string
          p_check_out: string
          p_block_type?: string
          p_guest_name?: string | null
          p_notes?: string | null
        }
        Returns: string
      }
      delete_room_block: {
        Args: { p_block_id: string }
        Returns: boolean
      }
      current_profile_role: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_available_room_ids: {
        Args: { p_check_in: string; p_check_out: string; p_guests?: number }
        Returns: {
          available_hotel_id: string
          available_room_id: string
        }[]
      }
      get_room_unavailable_ranges: {
        Args: { p_room_id: string }
        Returns: {
          check_in: string
          check_out: string
        }[]
      }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      issue_phone_code: {
        Args: { p_user: string }
        Returns: {
          code: string
          expires_at: string
          phone: string
          verification_id: string
        }[]
      }
      mark_all_notifications_read: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      mark_phone_code_sent: {
        Args: { p_id: string; p_ok: boolean }
        Returns: undefined
      }
      record_site_view: {
        Args: { p_key?: string; p_kind: string; p_session: string }
        Returns: undefined
      }
      save_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string }
        Returns: undefined
      }
      set_account_status: {
        Args: { p_status: string; p_user: string }
        Returns: {
          account_status: string
          avatar_path: string | null
          created_at: string | null
          email: string | null
          first_name: string | null
          full_name: string | null
          id: string
          last_name: string | null
          phone: string | null
          phone_verified_at: string | null
          role: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      site_view_totals: {
        Args: Record<PropertyKey, never>
        Returns: {
          all_time: number
          last_30_days: number
          last_7_days: number
          today: number
        }[]
      }
      verify_phone_code: { Args: { p_code: string }; Returns: Json }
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
  public: {
    Enums: {},
  },
} as const
