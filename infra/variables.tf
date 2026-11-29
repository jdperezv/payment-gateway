variable "aws_region" {
  description = "Región de AWS donde se despliega todo"
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Prefijo para nombrar los recursos"
  type        = string
  default     = "checkout-flow"
}

# ---------- Pasarela de pagos (sandbox) ----------

variable "payment_gateway_url" {
  description = "URL base de la API sandbox de la pasarela"
  type        = string
}

variable "payment_gateway_public_key" {
  description = "Llave pública del sandbox"
  type        = string
  sensitive   = true
}

variable "payment_gateway_private_key" {
  description = "Llave privada del sandbox"
  type        = string
  sensitive   = true
}

variable "payment_gateway_integrity_secret" {
  description = "Secreto de integridad del sandbox"
  type        = string
  sensitive   = true
}

# ---------- Tarifas ----------

variable "base_fee_in_cents" {
  description = "Base fee en centavos"
  type        = number
  default     = 300000
}

variable "delivery_fee_in_cents" {
  description = "Delivery fee en centavos"
  type        = number
  default     = 1000000
}

# ---------- Base de datos ----------

variable "db_instance_class" {
  description = "Tipo de instancia de RDS (db.t4g.micro entra en la capa gratuita)"
  type        = string
  default     = "db.t4g.micro"
}

variable "alarm_email" {
  description = "Correo que recibe las alarmas de ventas y errores (vacío = sin notificaciones por correo)"
  type        = string
  default     = ""
}

variable "lambda_package_path" {
  description = "Carpeta con el backend compilado y sus dependencias de producción"
  type        = string
  default     = "../build/lambda"
}
