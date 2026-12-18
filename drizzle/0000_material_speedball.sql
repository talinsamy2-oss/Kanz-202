CREATE TABLE "audit_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_name" text NOT NULL,
	"actor_role" text NOT NULL,
	"action" text NOT NULL,
	"target" text NOT NULL,
	"severity" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "barcode_catalog" (
	"barcode" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"default_price" double precision NOT NULL,
	"unit_label" text NOT NULL,
	"category" text NOT NULL,
	"sub_category" text,
	"category_id" text,
	"sub_category_id" text,
	"image" text NOT NULL,
	"video_url" text,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_audit_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"store_id" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"actor_name" text NOT NULL,
	"actor_store_role" text NOT NULL,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"summary" text NOT NULL,
	"amount_impact" double precision,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_contacts" (
	"id" text PRIMARY KEY NOT NULL,
	"store_id" text NOT NULL,
	"contact_type" text NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"company_name" text,
	"address" text,
	"tax_number" text,
	"credit_limit" double precision,
	"receivable_balance" double precision DEFAULT 0 NOT NULL,
	"payable_balance" double precision DEFAULT 0 NOT NULL,
	"notes" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_expenses" (
	"id" text PRIMARY KEY NOT NULL,
	"store_id" text NOT NULL,
	"category" text NOT NULL,
	"title" text NOT NULL,
	"amount" double precision NOT NULL,
	"account_id" text NOT NULL,
	"payment_method" text NOT NULL,
	"reference_code" text,
	"expense_date" text NOT NULL,
	"notes" text,
	"operation_id" text,
	"created_by_user_id" text NOT NULL,
	"created_by_name" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_invoices" (
	"id" text PRIMARY KEY NOT NULL,
	"store_id" text NOT NULL,
	"invoice_number" text NOT NULL,
	"invoice_type" text NOT NULL,
	"original_invoice_id" text,
	"contact_id" text,
	"contact_name" text NOT NULL,
	"contact_phone" text,
	"items" jsonb NOT NULL,
	"subtotal" double precision NOT NULL,
	"discount_total" double precision DEFAULT 0 NOT NULL,
	"tax_rate_bps" integer DEFAULT 0 NOT NULL,
	"tax_amount" double precision DEFAULT 0 NOT NULL,
	"extra_fee" double precision DEFAULT 0 NOT NULL,
	"grand_total" double precision NOT NULL,
	"paid_amount" double precision DEFAULT 0 NOT NULL,
	"due_amount" double precision DEFAULT 0 NOT NULL,
	"payment_method" text NOT NULL,
	"due_date" text,
	"status" text NOT NULL,
	"notes" text,
	"operation_id" text,
	"payments" jsonb NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_by_name" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	CONSTRAINT "business_invoices_operation_id_unique" UNIQUE("operation_id")
);
--> statement-breakpoint
CREATE TABLE "business_offers" (
	"id" text PRIMARY KEY NOT NULL,
	"store_id" text NOT NULL,
	"product_id" text NOT NULL,
	"product_title" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"offer_price" double precision NOT NULL,
	"original_price" double precision NOT NULL,
	"max_quantity" integer NOT NULL,
	"sold_quantity" integer DEFAULT 0 NOT NULL,
	"starts_at" text NOT NULL,
	"ends_at" text NOT NULL,
	"status" text NOT NULL,
	"published_to_storefront" boolean DEFAULT false NOT NULL,
	"terms" text,
	"created_by_user_id" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"parent_id" text,
	"description" text,
	"vendor_type" text,
	"sort_order" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"sender_id" text NOT NULL,
	"sender_name" text NOT NULL,
	"sender_role" text NOT NULL,
	"text" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "craft_quotes" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text,
	"customer_id" text NOT NULL,
	"customer_name" text NOT NULL,
	"customer_phone" text NOT NULL,
	"craftsman_user_id" text NOT NULL,
	"store_id" text NOT NULL,
	"store_name" text NOT NULL,
	"service_category" text NOT NULL,
	"problem_title" text NOT NULL,
	"problem_description" text NOT NULL,
	"governorate" text NOT NULL,
	"district" text NOT NULL,
	"address" text NOT NULL,
	"preferred_date" text,
	"preferred_slot" text,
	"urgency" text DEFAULT 'normal' NOT NULL,
	"quoted_amount" double precision,
	"estimated_duration_minutes" integer,
	"warranty_days" integer,
	"craftsman_notes" text,
	"status" text DEFAULT 'pending_quote' NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customer_trust_scores" (
	"customer_id" text PRIMARY KEY NOT NULL,
	"phone" text NOT NULL,
	"completed_orders_count" integer DEFAULT 0 NOT NULL,
	"rejected_cod_count" integer DEFAULT 0 NOT NULL,
	"is_cod_blocked" boolean DEFAULT false NOT NULL,
	"trust_score" double precision DEFAULT 100 NOT NULL,
	"last_high_value_otp_verified_at" text,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "direct_transport_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"tracking_code" text NOT NULL,
	"customer_id" text NOT NULL,
	"customer_name" text NOT NULL,
	"customer_phone" text NOT NULL,
	"recipient_name" text NOT NULL,
	"recipient_phone" text NOT NULL,
	"scope" text NOT NULL,
	"vehicle_type" text NOT NULL,
	"pricing_mode" text NOT NULL,
	"cargo_title" text NOT NULL,
	"cargo_description" text NOT NULL,
	"estimated_weight_kg" double precision,
	"fragile" boolean,
	"pickup_governorate" text NOT NULL,
	"pickup_district" text NOT NULL,
	"pickup_address" text NOT NULL,
	"pickup_lat" double precision,
	"pickup_lng" double precision,
	"dropoff_governorate" text NOT NULL,
	"dropoff_district" text NOT NULL,
	"dropoff_address" text NOT NULL,
	"dropoff_lat" double precision,
	"dropoff_lng" double precision,
	"estimated_tariff" double precision NOT NULL,
	"customer_budget" double precision NOT NULL,
	"agreed_price" double precision,
	"payment_method" text NOT NULL,
	"payment_reference" text,
	"paid_from_wallet" boolean,
	"status" text NOT NULL,
	"driver_id" text,
	"driver_name" text,
	"driver_phone" text,
	"linked_order_id" text,
	"linked_haraj_id" text,
	"notes" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	CONSTRAINT "direct_transport_requests_tracking_code_unique" UNIQUE("tracking_code")
);
--> statement-breakpoint
CREATE TABLE "driver_wallets" (
	"driver_id" text PRIMARY KEY NOT NULL,
	"driver_name" text,
	"driver_phone" text,
	"credit_limit" double precision DEFAULT 50000 NOT NULL,
	"current_cash_custody" double precision DEFAULT 0 NOT NULL,
	"available_earnings" double precision DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"tier" text DEFAULT 'BRONZE' NOT NULL,
	"on_time_delivery_rate" double precision DEFAULT 98 NOT NULL,
	"remittance_compliance_score" double precision DEFAULT 100 NOT NULL,
	"total_orders_delivered" integer DEFAULT 0 NOT NULL,
	"last_remittance_at" text,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "favorite_stores" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"store_id" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "governorates" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"base_delivery_fee" double precision NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"districts" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "haraj_listings" (
	"id" text PRIMARY KEY NOT NULL,
	"seller_id" text NOT NULL,
	"seller_name" text NOT NULL,
	"seller_phone" text NOT NULL,
	"seller_rating" double precision DEFAULT 5 NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"category" text NOT NULL,
	"condition" text NOT NULL,
	"price" double precision NOT NULL,
	"negotiable" boolean DEFAULT true NOT NULL,
	"governorate" text NOT NULL,
	"district" text NOT NULL,
	"address" text,
	"images" jsonb NOT NULL,
	"suggested_vehicle" text NOT NULL,
	"status" text NOT NULL,
	"escrow_order_id" text,
	"views_count" integer DEFAULT 0 NOT NULL,
	"reports_count" integer DEFAULT 0 NOT NULL,
	"moderation_note" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "haraj_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"listing_id" text NOT NULL,
	"sender_id" text NOT NULL,
	"sender_name" text NOT NULL,
	"sender_role" text NOT NULL,
	"offer_amount" double precision,
	"text" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "haraj_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"listing_id" text NOT NULL,
	"listing_title" text NOT NULL,
	"reporter_id" text NOT NULL,
	"reporter_name" text NOT NULL,
	"reason" text NOT NULL,
	"details" text,
	"status" text NOT NULL,
	"reviewed_by_name" text,
	"reviewed_at" text,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" text PRIMARY KEY NOT NULL,
	"tracking_code" text NOT NULL,
	"customer_id" text NOT NULL,
	"customer_name" text NOT NULL,
	"customer_phone" text NOT NULL,
	"store_id" text NOT NULL,
	"store_name" text NOT NULL,
	"vendor_type" text NOT NULL,
	"pickup_governorate" text NOT NULL,
	"pickup_district" text NOT NULL,
	"dropoff_governorate" text NOT NULL,
	"dropoff_district" text NOT NULL,
	"dropoff_address" text NOT NULL,
	"coordinates" jsonb NOT NULL,
	"items" jsonb NOT NULL,
	"payment_method" text NOT NULL,
	"payment_reference" text,
	"paid_from_wallet" boolean,
	"customer_confirmed_receipt" boolean,
	"customer_rating" integer,
	"status" text NOT NULL,
	"driver_id" text,
	"driver_name" text,
	"driver_phone" text,
	"financials" jsonb NOT NULL,
	"settlement_status" text NOT NULL,
	"escrow_stage" text,
	"payment_verification_status" text,
	"delivery_pin" text,
	"pickup_pin" text,
	"dispute_status" text,
	"dispute_reason" text,
	"dispute_opened_by" text,
	"dispute_resolved_note" text,
	"escrow_verified_at" text,
	"escrow_released_at" text,
	"scheduled_date" text,
	"scheduled_slot" text,
	"craft_inspection_notes" text,
	"source_kind" text,
	"seller_user_id" text,
	"linked_transport_id" text,
	"linked_haraj_id" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	CONSTRAINT "orders_tracking_code_unique" UNIQUE("tracking_code")
);
--> statement-breakpoint
CREATE TABLE "otp_challenges" (
	"phone" text PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"role" text NOT NULL,
	"name" text NOT NULL,
	"purpose" text NOT NULL,
	"challenge_id" text NOT NULL,
	"delivery_mode" text NOT NULL,
	"whatsapp_message_dispatched" boolean DEFAULT false NOT NULL,
	"whatsapp_dispatched_at" text,
	"telegram_chat_id" text,
	"expires_at" integer NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"created_at" text NOT NULL,
	CONSTRAINT "otp_challenges_challenge_id_unique" UNIQUE("challenge_id")
);
--> statement-breakpoint
CREATE TABLE "platform_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"doc_type" text NOT NULL,
	"doc_number" text NOT NULL,
	"title" text NOT NULL,
	"issuer_name" text NOT NULL,
	"recipient_name" text,
	"recipient_phone" text,
	"store_id" text,
	"order_id" text,
	"total_amount" double precision,
	"summary_text" text NOT NULL,
	"sent_by_user_id" text NOT NULL,
	"sent_by_name" text NOT NULL,
	"sent_by_role" text NOT NULL,
	"status" text DEFAULT 'sent' NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" text PRIMARY KEY NOT NULL,
	"store_id" text NOT NULL,
	"barcode" text,
	"sku" text,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"price" double precision NOT NULL,
	"purchase_price" double precision,
	"unit_label" text NOT NULL,
	"base_unit" text,
	"unit_conversions" jsonb,
	"stock_qty" integer DEFAULT 0,
	"min_stock" integer DEFAULT 5,
	"supplier_id" text,
	"track_inventory" boolean DEFAULT true,
	"category" text NOT NULL,
	"sub_category" text,
	"category_id" text,
	"sub_category_id" text,
	"image" text NOT NULL,
	"video_url" text,
	"in_stock" boolean DEFAULT true NOT NULL,
	"is_service" boolean,
	"estimated_duration_minutes" integer,
	"warranty_included" boolean
);
--> statement-breakpoint
CREATE TABLE "real_estate_ads" (
	"id" text PRIMARY KEY NOT NULL,
	"tracking_code" text NOT NULL,
	"publisher_id" text NOT NULL,
	"publisher_name" text NOT NULL,
	"publisher_phone" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"category" text NOT NULL,
	"listing_type" text NOT NULL,
	"price" double precision NOT NULL,
	"currency" text DEFAULT 'YER' NOT NULL,
	"period_label" text,
	"area_square_meters" double precision,
	"area_local_measure" text,
	"rooms_count" integer,
	"bathrooms_count" integer,
	"floors_count" integer,
	"furnishing_status" text,
	"amenities" jsonb NOT NULL,
	"governorate" text NOT NULL,
	"district" text NOT NULL,
	"address" text NOT NULL,
	"lat" double precision,
	"lng" double precision,
	"images" jsonb NOT NULL,
	"video_url" text,
	"listing_fee" double precision NOT NULL,
	"fee_wallet_provider" text NOT NULL,
	"fee_payment_reference" text NOT NULL,
	"payment_receipt_photo" text,
	"duration_days" integer DEFAULT 30 NOT NULL,
	"status" text NOT NULL,
	"rejection_reason" text,
	"moderation_note" text,
	"approved_at" text,
	"approved_by_name" text,
	"expires_at" text,
	"renewed_count" integer DEFAULT 0 NOT NULL,
	"last_renewed_at" text,
	"views_count" integer DEFAULT 0 NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_movements" (
	"id" text PRIMARY KEY NOT NULL,
	"store_id" text NOT NULL,
	"product_id" text NOT NULL,
	"product_title" text NOT NULL,
	"movement_type" text NOT NULL,
	"qty_delta" integer NOT NULL,
	"qty_before" integer NOT NULL,
	"qty_after" integer NOT NULL,
	"unit_name" text NOT NULL,
	"unit_qty" integer NOT NULL,
	"conversion_factor" integer DEFAULT 1 NOT NULL,
	"unit_cost" double precision,
	"reference_type" text,
	"reference_id" text,
	"reason" text,
	"operation_id" text,
	"created_by_user_id" text NOT NULL,
	"created_by_name" text NOT NULL,
	"created_at" text NOT NULL,
	CONSTRAINT "stock_movements_operation_id_unique" UNIQUE("operation_id")
);
--> statement-breakpoint
CREATE TABLE "stocktake_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"store_id" text NOT NULL,
	"session_number" text NOT NULL,
	"status" text NOT NULL,
	"notes" text,
	"items" jsonb NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_by_name" text NOT NULL,
	"approved_by_user_id" text,
	"approved_by_name" text,
	"approved_at" text,
	"operation_id" text,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "store_account_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"store_id" text NOT NULL,
	"account_id" text NOT NULL,
	"account_name" text NOT NULL,
	"direction" text NOT NULL,
	"amount" double precision NOT NULL,
	"source_type" text NOT NULL,
	"source_id" text NOT NULL,
	"description" text NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_by_name" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "store_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"store_id" text NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"account_type" text NOT NULL,
	"balance" double precision DEFAULT 0 NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "store_members" (
	"id" text PRIMARY KEY NOT NULL,
	"store_id" text NOT NULL,
	"user_id" text NOT NULL,
	"user_name" text NOT NULL,
	"user_phone" text NOT NULL,
	"store_role" text NOT NULL,
	"permissions" jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"added_by_user_id" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stores" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"vendor_type" text NOT NULL,
	"category" text NOT NULL,
	"sub_category" text,
	"category_id" text,
	"sub_category_id" text,
	"governorate" text NOT NULL,
	"district" text NOT NULL,
	"description" text NOT NULL,
	"image" text NOT NULL,
	"rating" double precision DEFAULT 5 NOT NULL,
	"delivery_minutes" integer DEFAULT 30 NOT NULL,
	"verified" boolean DEFAULT true NOT NULL,
	"is_open" boolean DEFAULT true NOT NULL,
	"commission_override_percent" double precision,
	"craft_specialty" text,
	"experience_years" integer,
	"warranty_days" integer,
	"working_hours" text,
	"emergency_service" boolean,
	"base_inspection_fee" double precision,
	"portfolio_images" jsonb,
	"business_settings" jsonb,
	"invoice_seq" integer DEFAULT 0 NOT NULL,
	"wholesale_seq" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transport_bids" (
	"id" text PRIMARY KEY NOT NULL,
	"request_id" text NOT NULL,
	"driver_id" text NOT NULL,
	"driver_name" text NOT NULL,
	"driver_phone" text NOT NULL,
	"driver_rating" double precision DEFAULT 5 NOT NULL,
	"vehicle_type" text NOT NULL,
	"vehicle_label" text NOT NULL,
	"bid_amount" double precision NOT NULL,
	"eta_minutes" integer NOT NULL,
	"note" text,
	"status" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"uid" text,
	"username" text,
	"password_hash" text,
	"token_version" integer DEFAULT 1 NOT NULL,
	"must_reset_password" boolean DEFAULT false NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"role" text NOT NULL,
	"staff_title" text,
	"permissions" jsonb,
	"governorate" text NOT NULL,
	"district" text NOT NULL,
	"saved_address" text,
	"whatsapp_verified" boolean DEFAULT false NOT NULL,
	"account_status" text DEFAULT 'pending_approval' NOT NULL,
	"wallet_balance" double precision DEFAULT 0 NOT NULL,
	"preferred_wallet" text DEFAULT 'jaib' NOT NULL,
	"wallet_number" text DEFAULT '' NOT NULL,
	"is_online" boolean,
	"vehicle_type" text,
	"national_id_photo" text,
	"vehicle_docs_photo" text,
	"craft_specialty" text,
	"craft_bio" text,
	"craft_experience_years" integer,
	"craft_warranty_days" integer,
	"craft_working_hours" text,
	"craft_emergency_available" boolean,
	"rating" double precision DEFAULT 5 NOT NULL,
	"created_at" text NOT NULL,
	CONSTRAINT "users_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
CREATE TABLE "wallet_transactions" (
	"id" text PRIMARY KEY NOT NULL,
	"operation_id" text,
	"order_id" text,
	"actor_user_id" text,
	"target_user_id" text,
	"from_user" text NOT NULL,
	"to_user" text NOT NULL,
	"wallet_provider" text NOT NULL,
	"reference_code" text NOT NULL,
	"amount" double precision NOT NULL,
	"tx_type" text NOT NULL,
	"status" text NOT NULL,
	"note" text,
	"created_at" text NOT NULL,
	CONSTRAINT "wallet_transactions_operation_id_unique" UNIQUE("operation_id")
);
--> statement-breakpoint
CREATE TABLE "wholesale_listings" (
	"id" text PRIMARY KEY NOT NULL,
	"seller_store_id" text NOT NULL,
	"seller_store_name" text NOT NULL,
	"product_id" text NOT NULL,
	"product_title" text NOT NULL,
	"product_image" text NOT NULL,
	"unit_name" text NOT NULL,
	"conversion_factor" integer DEFAULT 1 NOT NULL,
	"min_order_qty" integer DEFAULT 1 NOT NULL,
	"base_wholesale_price" double precision NOT NULL,
	"tiers" jsonb NOT NULL,
	"notes" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wholesale_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"wholesale_order_id" text NOT NULL,
	"sender_store_id" text NOT NULL,
	"sender_user_id" text NOT NULL,
	"sender_name" text NOT NULL,
	"text" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wholesale_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"order_number" text NOT NULL,
	"seller_store_id" text NOT NULL,
	"seller_store_name" text NOT NULL,
	"buyer_store_id" text NOT NULL,
	"buyer_store_name" text NOT NULL,
	"buyer_user_id" text NOT NULL,
	"items" jsonb NOT NULL,
	"subtotal" double precision NOT NULL,
	"requires_delivery" boolean DEFAULT false NOT NULL,
	"delivery_fee" double precision DEFAULT 0 NOT NULL,
	"platform_commission_percent" double precision DEFAULT 0 NOT NULL,
	"platform_commission_amount" double precision DEFAULT 0 NOT NULL,
	"seller_net_payout" double precision NOT NULL,
	"buyer_total_payable" double precision NOT NULL,
	"linked_platform_order_id" text,
	"status" text NOT NULL,
	"payment_note" text,
	"notes" text,
	"operation_id" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "business_contacts" ADD CONSTRAINT "business_contacts_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_expenses" ADD CONSTRAINT "business_expenses_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_invoices" ADD CONSTRAINT "business_invoices_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_offers" ADD CONSTRAINT "business_offers_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_trust_scores" ADD CONSTRAINT "customer_trust_scores_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_wallets" ADD CONSTRAINT "driver_wallets_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorite_stores" ADD CONSTRAINT "favorite_stores_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorite_stores" ADD CONSTRAINT "favorite_stores_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "haraj_messages" ADD CONSTRAINT "haraj_messages_listing_id_haraj_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."haraj_listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "haraj_reports" ADD CONSTRAINT "haraj_reports_listing_id_haraj_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."haraj_listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_sessions" ADD CONSTRAINT "stocktake_sessions_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_account_entries" ADD CONSTRAINT "store_account_entries_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_accounts" ADD CONSTRAINT "store_accounts_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_members" ADD CONSTRAINT "store_members_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_members" ADD CONSTRAINT "store_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stores" ADD CONSTRAINT "stores_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_bids" ADD CONSTRAINT "transport_bids_request_id_direct_transport_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."direct_transport_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wholesale_listings" ADD CONSTRAINT "wholesale_listings_seller_store_id_stores_id_fk" FOREIGN KEY ("seller_store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wholesale_messages" ADD CONSTRAINT "wholesale_messages_wholesale_order_id_wholesale_orders_id_fk" FOREIGN KEY ("wholesale_order_id") REFERENCES "public"."wholesale_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "business_invoices_store_number_idx" ON "business_invoices" USING btree ("store_id","invoice_number");