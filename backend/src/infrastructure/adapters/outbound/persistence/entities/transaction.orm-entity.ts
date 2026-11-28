import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type {
  ShippingAddress,
  TransactionStatus,
} from '../../../../../domain/entities/transaction';

@Entity({ name: 'transactions' })
export class TransactionOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 64, unique: true })
  reference!: string;

  @Column({ name: 'product_id', type: 'uuid' })
  productId!: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @Column({ type: 'integer' })
  quantity!: number;

  @Column({ name: 'product_amount_in_cents', type: 'integer' })
  productAmountInCents!: number;

  @Column({ name: 'base_fee_in_cents', type: 'integer' })
  baseFeeInCents!: number;

  @Column({ name: 'delivery_fee_in_cents', type: 'integer' })
  deliveryFeeInCents!: number;

  @Column({ name: 'total_in_cents', type: 'integer' })
  totalInCents!: number;

  @Column({ type: 'char', length: 3 })
  currency!: string;

  @Column({
    type: 'enum',
    enumName: 'transaction_status',
    enum: ['PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR'],
  })
  status!: TransactionStatus;

  @Column({
    name: 'gateway_transaction_id',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  gatewayTransactionId!: string | null;

  @Column({ name: 'card_brand', type: 'varchar', length: 20, nullable: true })
  cardBrand!: string | null;

  @Column({ name: 'card_last_four', type: 'char', length: 4, nullable: true })
  cardLastFour!: string | null;

  @Column({ name: 'shipping_address', type: 'jsonb' })
  shippingAddress!: ShippingAddress;

  @Column({
    name: 'status_message',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  statusMessage!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
