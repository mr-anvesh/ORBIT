import twilio from 'twilio';

const DISPATCH_NUMBERS = {
  police: process.env.DISPATCH_POLICE_NUMBER || '+1234567890',
  ambulance: process.env.DISPATCH_AMBULANCE_NUMBER || '+1234567890',
  fire: process.env.DISPATCH_FIRE_NUMBER || '+1234567890',
};

function getTwilioClient() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  
  if (!accountSid || !authToken) {
    return null;
  }
  
  return twilio(accountSid, authToken);
}

export function getDispatchNumber(serviceType) {
  return DISPATCH_NUMBERS[serviceType] || DISPATCH_NUMBERS.police;
}

export async function placeDispatchCall(phoneNumber, emergencyDetails) {
  const isDemoMode = process.env.DEMO_MODE !== 'false';
  const fromNumber = process.env.TWILIO_PHONE_NUMBER;
  
  if (isDemoMode) {
    console.log(`[DEMO MODE] Would call ${phoneNumber} with message:`);
    console.log(`Emergency: ${emergencyDetails.summary}`);
    console.log(`Classification: ${emergencyDetails.classification}`);
    console.log(`Severity: ${emergencyDetails.severity}`);
    console.log(`Location: ${emergencyDetails.location || 'Unknown'}`);
    
    return {
      success: true,
      demo: true,
      sid: `DEMO_${Date.now()}`,
      to: phoneNumber,
      message: `Demo call logged to ${phoneNumber}`
    };
  }
  
  const client = getTwilioClient();
  if (!client) {
    throw new Error('Twilio credentials not configured');
  }
  
  const twimlMessage = `
    <Response>
      <Say voice="alice">
        Emergency dispatch alert. 
        Classification: ${emergencyDetails.classification}. 
        Severity: ${emergencyDetails.severity}. 
        ${emergencyDetails.summary}. 
        Location: ${emergencyDetails.location || 'Unknown'}. 
        Please respond immediately.
      </Say>
      <Pause length="1"/>
      <Say voice="alice">
        Repeating. ${emergencyDetails.summary}. 
        Location: ${emergencyDetails.location || 'Unknown'}.
      </Say>
    </Response>
  `.trim();
  
  try {
    const call = await client.calls.create({
      twiml: twimlMessage,
      to: phoneNumber,
      from: fromNumber,
    });
    
    return {
      success: true,
      demo: false,
      sid: call.sid,
      to: phoneNumber,
      status: call.status,
    };
  } catch (error) {
    console.error('Twilio call error:', error);
    throw error;
  }
}

export async function dispatchServices(services, emergencyDetails) {
  const results = [];
  
  for (const service of services) {
    const number = getDispatchNumber(service);
    try {
      const result = await placeDispatchCall(number, emergencyDetails);
      results.push({ service, number, ...result });
    } catch (error) {
      results.push({ service, number, success: false, error: error.message });
    }
  }
  
  return results;
}
