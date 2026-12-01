import { useEffect, useState } from 'react'
import api from '../services/api'

function UpgradeBox() {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadUser() {
      const me = await api.get('/auth/me/')
      setUsername(me.data.username)
      setEmail(me.data.email)
    }
    loadUser()
  }, [])

  async function confirmPayment(response) {
    try {
      await api.post('/payments/verify/', {
        razorpay_order_id: response.razorpay_order_id,
        razorpay_payment_id: response.razorpay_payment_id,
        razorpay_signature: response.razorpay_signature,
      })
      setDone(true)
    } catch (err) {
      setError('We could not confirm your payment. If money was taken, contact an admin.')
      setBusy(false)
    }
  }

  async function handlePay() {
    setError('')
    setBusy(true)

    let order = null
    try {
      const response = await api.post('/payments/create-order/')
      order = response.data
    } catch (err) {
      if (err.response && err.response.data.error) {
        setError(err.response.data.error)
      } else {
        setError('Could not start the payment. Is the backend running?')
      }
      setBusy(false)
      return
    }

    if (!window.Razorpay) {
      setError('The payment window could not be loaded. Check your internet and refresh the page.')
      setBusy(false)
      return
    }

    const options = {
      key: order.key_id,
      amount: order.amount,
      currency: order.currency,
      name: 'BudgetBuddy',
      description: 'Premium upgrade',
      order_id: order.order_id,
      prefill: { name: username, email: email },
      theme: { color: '#4f46e5' },
      handler: function (response) {
        confirmPayment(response)
      },
      modal: {
        ondismiss: function () {
          setBusy(false)
        },
      },
    }

    const checkout = new window.Razorpay(options)
    checkout.on('payment.failed', function (response) {
      setError('Payment failed: ' + response.error.description)
      setBusy(false)
    })
    checkout.open()
  }

  if (done) {
    return (
      <div>
        <div className="success">Payment successful. You are now a premium user.</div>
        <button className="btn btn-small" type="button" onClick={() => window.location.reload()}>
          Open my reports
        </button>
      </div>
    )
  }

  return (
    <div>
      {error && <div className="error">{error}</div>}

      <button className="btn btn-small" type="button" onClick={handlePay} disabled={busy}>
        {busy ? 'Please wait...' : 'Upgrade to Premium for Rs. 99'}
      </button>
      <p className="muted hint">One-time payment. This is a test payment, so no real money is charged.</p>
    </div>
  )
}

export default UpgradeBox