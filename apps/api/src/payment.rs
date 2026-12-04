use std::sync::Mutex;

use async_trait::async_trait;

/// QRIS yang dibuat gateway untuk satu Tagihan.
#[derive(Clone, Debug, PartialEq)]
pub struct Qris {
    pub qr_url: String,
}

/// Gateway Pembayaran (Midtrans). Pelunasan tidak lewat trait ini: webhook dan
/// "Simulasikan bayar" memanggil satu fungsi pelunasan yang sama.
#[async_trait]
pub trait PaymentGateway: Send + Sync {
    async fn create_qris(&self, order_id: &str, gross_amount: i64) -> anyhow::Result<Qris>;
}

/// Fake untuk tes: mengembalikan QRIS yang diatur, atau gagal bila belum diatur.
#[derive(Default)]
pub struct FakePayment {
    result: Mutex<Option<Qris>>,
}

impl FakePayment {
    pub fn set(&self, result: Option<Qris>) {
        *self.result.lock().unwrap() = result;
    }
}

#[async_trait]
impl PaymentGateway for FakePayment {
    async fn create_qris(&self, _order_id: &str, _gross_amount: i64) -> anyhow::Result<Qris> {
        self.result
            .lock()
            .unwrap()
            .clone()
            .ok_or_else(|| anyhow::anyhow!("gateway Pembayaran gagal"))
    }
}
