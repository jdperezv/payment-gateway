output "app_url" {
  description = "URL pública de la aplicación"
  value       = "https://${aws_cloudfront_distribution.main.domain_name}"
}

output "api_url" {
  description = "URL pública de la API"
  value       = "https://${aws_cloudfront_distribution.main.domain_name}/api"
}

output "swagger_url" {
  description = "Documentación Swagger"
  value       = "https://${aws_cloudfront_distribution.main.domain_name}/api/docs"
}

output "sales_dashboard_url" {
  description = "Dashboard de ventas en la consola de CloudWatch"
  value       = "https://${var.aws_region}.console.aws.amazon.com/cloudwatch/home?region=${var.aws_region}#dashboards/dashboard/${local.dashboard_name}"
}

output "frontend_bucket" {
  description = "Bucket donde se sube el build del frontend"
  value       = aws_s3_bucket.frontend.bucket
}

output "cloudfront_distribution_id" {
  description = "ID de la distribución (para invalidar caché)"
  value       = aws_cloudfront_distribution.main.id
}

output "db_host" {
  description = "Endpoint de RDS"
  value       = aws_db_instance.main.address
}

output "db_user" {
  value = aws_db_instance.main.username
}

output "db_name" {
  value = aws_db_instance.main.db_name
}

output "db_password" {
  description = "Contraseña de RDS (solo para inicializar el esquema)"
  value       = random_password.db.result
  sensitive   = true
}
