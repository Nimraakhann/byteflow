// Payment Verification Utility
// Handles automatic verification of bank transfers through various methods

/**
 * Payment Gateway Integration Options:
 * 1. Stripe - International payments
 * 2. PayPal - International payments
 * 3. JazzCash - Pakistan
 * 4. EasyPaisa - Pakistan
 * 5. Bank APIs - Direct bank integration
 * 6. Webhook-based verification
 */

// Simulated payment gateway webhook handler
// In production, this would be a server-side endpoint
export const handlePaymentWebhook = async (webhookData) => {
  try {
    const { transactionId, amount, status, paymentMethod, metadata } = webhookData
    
    // Verify transaction
    if (status === 'completed' || status === 'success') {
      return {
        success: true,
        verified: true,
        transactionId,
        amount,
        verifiedAt: new Date().toISOString()
      }
    }
    
    return {
      success: false,
      verified: false,
      reason: 'Payment not completed'
    }
  } catch (error) {
    console.error('Webhook verification error:', error)
    return {
      success: false,
      verified: false,
      error: error.message
    }
  }
}

/**
 * Verify payment using transaction ID and amount matching
 * This is a basic verification method that can be used with any payment gateway
 */
export const verifyPaymentByTransaction = async (transactionId, expectedAmount, courseId, bankName = null, paymentGateway = 'jazzcash') => {
  try {
    // Call the PHP verification endpoint
    const formData = new FormData()
    formData.append('transactionId', transactionId)
    formData.append('expectedAmount', expectedAmount.toString())
    formData.append('courseId', courseId.toString())
    formData.append('paymentGateway', paymentGateway)
    if (bankName) {
      formData.append('bankName', bankName)
    }
    
    const response = await fetch('/forms/verify-payment.php', {
      method: 'POST',
      body: formData
    })
    
    if (response.ok) {
      const data = await response.json()
      return {
        success: true,
        verified: data.verified || false,
        transactionDetails: data.transactionDetails || null,
        message: data.message || ''
      }
    }
    
    return {
      success: false,
      verified: false,
      message: 'Verification API call failed'
    }
  } catch (error) {
    console.error('Payment verification error:', error)
    // Don't fail completely - allow manual verification as fallback
    return {
      success: false,
      verified: false,
      error: error.message,
      message: 'Verification service unavailable - will require manual verification'
    }
  }
}

/**
 * Poll for payment verification status
 * Useful when payment gateway doesn't support webhooks or processes payments asynchronously
 */
export const pollPaymentStatus = async (transactionId, maxAttempts = 30, interval = 2000, expectedAmount = null, courseId = null) => {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      // Use GET request to check payment status
      const url = new URL('/forms/verify-payment.php', window.location.origin)
      url.searchParams.append('transactionId', transactionId)
      if (expectedAmount) {
        url.searchParams.append('expectedAmount', expectedAmount.toString())
      }
      if (courseId) {
        url.searchParams.append('courseId', courseId.toString())
      }
      // Add payment gateway (default to jazzcash for polling)
      url.searchParams.append('paymentGateway', 'jazzcash')
      
      const response = await fetch(url.toString(), {
        method: 'GET'
      })
      
      if (response.ok) {
        const data = await response.json()
        
        if (data.verified === true || data.status === 'verified' || data.status === 'completed') {
          return {
            success: true,
            verified: true,
            transactionId,
            verifiedAt: new Date().toISOString(),
            message: 'Payment verified successfully'
          }
        }
        
        if (data.status === 'failed' || data.status === 'rejected') {
          return {
            success: false,
            verified: false,
            reason: 'Payment rejected'
          }
        }
        
        // If status is still pending, continue polling
        if (data.status === 'pending') {
          // Wait before next attempt
          await new Promise(resolve => setTimeout(resolve, interval))
          continue
        }
      }
      
      // Wait before next attempt
      await new Promise(resolve => setTimeout(resolve, interval))
    } catch (error) {
      console.error(`Polling attempt ${attempt + 1} failed:`, error)
      // Wait before next attempt even on error
      await new Promise(resolve => setTimeout(resolve, interval))
    }
  }
  
  return {
    success: false,
    verified: false,
    reason: 'Verification timeout - payment may still be processing'
  }
}

/**
 * Setup webhook listener for payment gateway
 * This would typically be on the backend
 */
export const setupWebhookListener = (paymentGateway) => {
  // This is a client-side helper
  // Actual webhook should be on backend server
  
  const webhookEndpoints = {
    'jazzcash': '/api/webhooks/jazzcash',
    'easypaisa': '/api/webhooks/easypaisa',
    'stripe': '/api/webhooks/stripe',
    'paypal': '/api/webhooks/paypal',
    'bank-api': '/api/webhooks/bank'
  }
  
  return webhookEndpoints[paymentGateway] || '/api/webhooks/default'
}

