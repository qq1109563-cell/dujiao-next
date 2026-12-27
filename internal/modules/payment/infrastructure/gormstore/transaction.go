package gormstore

import (
	"strings"

	"github.com/dujiao-next/internal/constants"
	cardsecretdomain "github.com/dujiao-next/internal/modules/cardsecret/domain"
	userdomain "github.com/dujiao-next/internal/modules/identity/user/domain"
	ordercontract "github.com/dujiao-next/internal/modules/order/contract"
	ordergormstore "github.com/dujiao-next/internal/modules/order/infrastructure/gormstore"
	paymentcontract "github.com/dujiao-next/internal/modules/payment/contract"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type transaction struct {
	ordercontract.Transaction
	db                    *gorm.DB
	guestCredentialSecret string
}

var _ paymentcontract.Transaction = transaction{}

// UseTransaction 将调用方已打开的数据库事务适配为支付工作单元。
func UseTransaction(tx *gorm.DB, guestCredentialSecret string) paymentcontract.Transaction {
	if tx == nil {
		return nil
	}
	secret := strings.TrimSpace(guestCredentialSecret)
	if secret == "" {
		panic("payment transaction: guest credential secret is required")
	}
	return transaction{
		Transaction:           ordergormstore.UseTransaction(tx, secret),
		db:                    tx,
		guestCredentialSecret: secret,
	}
}

func (tx transaction) Payments() paymentcontract.Store {
	return New(tx.db, tx.guestCredentialSecret)
}

func (tx transaction) PaymentChannels() paymentcontract.ChannelStore {
	return NewChannelStore(tx.db)
}

func (tx transaction) LockReservedCards(userID, orderID, productID, skuID uint, quantity int) (bool, error) {
	var payer userdomain.User
	lock := clause.Locking{Strength: "UPDATE"}
	result := tx.db.Clauses(lock).Select("id").Where("id = ? AND status = ? AND deleted_at IS NULL", userID, constants.UserStatusActive).Limit(1).Find(&payer)
	if result.Error != nil || result.RowsAffected != 1 {
		return false, result.Error
	}
	var cards []cardsecretdomain.Secret
	if err := tx.db.Clauses(lock).Select("id", "product_id", "sku_id", "status").
		Where("order_id = ? AND deleted_at IS NULL", orderID).Order("id ASC").Find(&cards).Error; err != nil {
		return false, err
	}
	for _, card := range cards {
		if card.Status != cardsecretdomain.StatusReserved || card.ProductID != productID || card.SKUID != skuID {
			return false, nil
		}
	}
	return quantity > 0 && len(cards) == quantity, nil
}

func (s *Store) WithinTransaction(fn func(paymentcontract.Transaction) error) error {
	if s == nil || s.db == nil || fn == nil {
		return nil
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		return fn(UseTransaction(tx, s.guestCredentialSecret))
	})
}
