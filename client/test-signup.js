// Quick test to verify the multi-step signup components can be imported
try {
  const MultiStepRegisterScreen = require('./screens/MultiStepRegisterScreen').default;
  console.log('✅ MultiStepRegisterScreen imported successfully');
  
  const RegisterStep1Name = require('./components/register/steps/RegisterStep1Name').RegisterStep1Name;
  console.log('✅ RegisterStep1Name imported successfully');
  
  const RegisterStep2Country = require('./components/register/steps/RegisterStep2Country').RegisterStep2Country;
  console.log('✅ RegisterStep2Country imported successfully');
  
  const RegisterStep3Languages = require('./components/register/steps/RegisterStep3Languages').RegisterStep3Languages;
  console.log('✅ RegisterStep3Languages imported successfully');
  
  const RegisterStep4Location = require('./components/register/steps/RegisterStep4Location').RegisterStep4Location;
  console.log('✅ RegisterStep4Location imported successfully');
  
  const RegisterStep5Account = require('./components/register/steps/RegisterStep5Account').RegisterStep5Account;
  console.log('✅ RegisterStep5Account imported successfully');
  
  console.log('🎉 All multi-step signup components imported successfully!');
} catch (error) {
  console.error('❌ Import error:', error.message);
}
