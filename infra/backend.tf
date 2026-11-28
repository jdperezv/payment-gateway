# API NestJS en AWS Lambda, expuesta con una Function URL que CloudFront usa como origen.

data "archive_file" "lambda" {
  type        = "zip"
  source_dir  = var.lambda_package_path
  output_path = "${path.module}/.build/lambda.zip"
}

resource "aws_iam_role" "lambda" {
  name = "${var.project_name}-api-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "lambda_logs" {
  role       = aws_iam_role.lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/aws/lambda/${var.project_name}-api"
  retention_in_days = 14
}

resource "aws_lambda_function" "api" {
  function_name    = "${var.project_name}-api"
  role             = aws_iam_role.lambda.arn
  runtime          = "nodejs22.x"
  architectures    = ["arm64"]
  handler          = "dist/lambda.handler"
  filename         = data.archive_file.lambda.output_path
  source_code_hash = data.archive_file.lambda.output_base64sha256
  memory_size      = 1024
  # El pago espera el resultado de la pasarela hasta ~15 s.
  timeout = 30

  environment {
    variables = {
      NODE_ENV = "production"
      # Mismo dominio que el frontend (CloudFront): no se necesita CORS.
      CORS_ORIGINS = ""

      DB_HOST     = aws_db_instance.main.address
      DB_PORT     = tostring(aws_db_instance.main.port)
      DB_USER     = aws_db_instance.main.username
      DB_PASSWORD = random_password.db.result
      DB_NAME     = aws_db_instance.main.db_name
      DB_SSL      = "true"

      PAYMENT_GATEWAY_URL              = var.payment_gateway_url
      PAYMENT_GATEWAY_PUBLIC_KEY       = var.payment_gateway_public_key
      PAYMENT_GATEWAY_PRIVATE_KEY      = var.payment_gateway_private_key
      PAYMENT_GATEWAY_INTEGRITY_SECRET = var.payment_gateway_integrity_secret
      PAYMENT_GATEWAY_TIMEOUT_MS       = "10000"
      PAYMENT_POLL_ATTEMPTS            = "10"
      PAYMENT_POLL_INTERVAL_MS         = "1500"

      BASE_FEE_IN_CENTS     = tostring(var.base_fee_in_cents)
      DELIVERY_FEE_IN_CENTS = tostring(var.delivery_fee_in_cents)
    }
  }

  depends_on = [
    aws_iam_role_policy_attachment.lambda_logs,
    aws_cloudwatch_log_group.api,
  ]
}

resource "aws_lambda_function_url" "api" {
  function_name      = aws_lambda_function.api.function_name
  authorization_type = "NONE"
}

resource "aws_lambda_permission" "function_url" {
  statement_id           = "AllowPublicFunctionUrl"
  action                 = "lambda:InvokeFunctionUrl"
  function_name          = aws_lambda_function.api.function_name
  principal              = "*"
  function_url_auth_type = "NONE"
}

resource "aws_lambda_permission" "function_url_invoke" {
  statement_id             = "AllowPublicInvokeViaFunctionUrl"
  action                   = "lambda:InvokeFunction"
  function_name            = aws_lambda_function.api.function_name
  principal                = "*"
  invoked_via_function_url = true
}
