import pomXml from '../../pom.xml?raw';
import configJson from '../../config/security-tracker.config.json?raw';
import appProps from '../main/resources/application.properties?raw';
import mainApp from '../main/java/com/foodtracker/FoodDeliveryTrackerApplication.java?raw';
import trackerProps from '../main/java/com/foodtracker/config/TrackerProperties.java?raw';
import trackerConfigLoader from '../main/java/com/foodtracker/config/TrackerConfigLoader.java?raw';
import securityConfig from '../main/java/com/foodtracker/config/SecurityConfig.java?raw';
import roleEnum from '../main/java/com/foodtracker/security/Role.java?raw';
import jwtPrincipal from '../main/java/com/foodtracker/security/JwtPrincipal.java?raw';
import jwtTokenService from '../main/java/com/foodtracker/security/JwtTokenService.java?raw';
import jwtAuthFilter from '../main/java/com/foodtracker/security/JwtAuthenticationFilter.java?raw';
import securityErrorWriter from '../main/java/com/foodtracker/security/SecurityErrorWriter.java?raw';
import apiErrorException from '../main/java/com/foodtracker/security/ApiErrorException.java?raw';
import userDirectory from '../main/java/com/foodtracker/security/UserDirectory.java?raw';
import deliveryStatus from '../main/java/com/foodtracker/domain/DeliveryStatus.java?raw';
import deliveryRecord from '../main/java/com/foodtracker/domain/DeliveryRecord.java?raw';
import inputValidation from '../main/java/com/foodtracker/service/InputValidationService.java?raw';
import deliveryRepository from '../main/java/com/foodtracker/service/DeliveryRepository.java?raw';
import deliveryService from '../main/java/com/foodtracker/service/DeliveryService.java?raw';
import apiErrorResponse from '../main/java/com/foodtracker/api/dto/ApiErrorResponse.java?raw';
import deliveryDtos from '../main/java/com/foodtracker/api/dto/DeliveryDtos.java?raw';
import globalExceptionHandler from '../main/java/com/foodtracker/api/GlobalApiExceptionHandler.java?raw';
import authController from '../main/java/com/foodtracker/api/AuthController.java?raw';
import deliveryController from '../main/java/com/foodtracker/api/DeliveryController.java?raw';
import adminSecurityController from '../main/java/com/foodtracker/api/AdminSecurityController.java?raw';
import jwtUnitTest from '../test/java/com/foodtracker/security/JwtTokenServiceAndConfigTest.java?raw';
import integrationTest from '../test/java/com/foodtracker/api/DeliverySecurityIntegrationTest.java?raw';
import ciWorkflow from '../../.github/workflows/ci.yml?raw';
import runScript from '../../run.sh?raw';
import readmeMd from '../../README.md?raw';

export interface ProjectFileEntry {
  path: string;
  group: 'Build & Ops' | 'Configuration' | 'Security & JWT' | 'API & Domain' | 'Tests';
  language: string;
  content: string;
}

export const PROJECT_FILES: ProjectFileEntry[] = [
  { path: 'pom.xml', group: 'Build & Ops', language: 'xml', content: pomXml },
  { path: 'run.sh', group: 'Build & Ops', language: 'bash', content: runScript },
  { path: '.github/workflows/ci.yml', group: 'Build & Ops', language: 'yaml', content: ciWorkflow },
  { path: 'README.md', group: 'Build & Ops', language: 'markdown', content: readmeMd },
  { path: 'config/security-tracker.config.json', group: 'Configuration', language: 'json', content: configJson },
  { path: 'src/main/resources/application.properties', group: 'Configuration', language: 'properties', content: appProps },
  { path: 'src/main/java/com/foodtracker/FoodDeliveryTrackerApplication.java', group: 'Configuration', language: 'java', content: mainApp },
  { path: 'src/main/java/com/foodtracker/config/TrackerProperties.java', group: 'Configuration', language: 'java', content: trackerProps },
  { path: 'src/main/java/com/foodtracker/config/TrackerConfigLoader.java', group: 'Configuration', language: 'java', content: trackerConfigLoader },
  { path: 'src/main/java/com/foodtracker/config/SecurityConfig.java', group: 'Security & JWT', language: 'java', content: securityConfig },
  { path: 'src/main/java/com/foodtracker/security/JwtTokenService.java', group: 'Security & JWT', language: 'java', content: jwtTokenService },
  { path: 'src/main/java/com/foodtracker/security/JwtAuthenticationFilter.java', group: 'Security & JWT', language: 'java', content: jwtAuthFilter },
  { path: 'src/main/java/com/foodtracker/security/JwtPrincipal.java', group: 'Security & JWT', language: 'java', content: jwtPrincipal },
  { path: 'src/main/java/com/foodtracker/security/Role.java', group: 'Security & JWT', language: 'java', content: roleEnum },
  { path: 'src/main/java/com/foodtracker/security/SecurityErrorWriter.java', group: 'Security & JWT', language: 'java', content: securityErrorWriter },
  { path: 'src/main/java/com/foodtracker/security/ApiErrorException.java', group: 'Security & JWT', language: 'java', content: apiErrorException },
  { path: 'src/main/java/com/foodtracker/security/UserDirectory.java', group: 'Security & JWT', language: 'java', content: userDirectory },
  { path: 'src/main/java/com/foodtracker/domain/DeliveryStatus.java', group: 'API & Domain', language: 'java', content: deliveryStatus },
  { path: 'src/main/java/com/foodtracker/domain/DeliveryRecord.java', group: 'API & Domain', language: 'java', content: deliveryRecord },
  { path: 'src/main/java/com/foodtracker/service/InputValidationService.java', group: 'API & Domain', language: 'java', content: inputValidation },
  { path: 'src/main/java/com/foodtracker/service/DeliveryRepository.java', group: 'API & Domain', language: 'java', content: deliveryRepository },
  { path: 'src/main/java/com/foodtracker/service/DeliveryService.java', group: 'API & Domain', language: 'java', content: deliveryService },
  { path: 'src/main/java/com/foodtracker/api/GlobalApiExceptionHandler.java', group: 'API & Domain', language: 'java', content: globalExceptionHandler },
  { path: 'src/main/java/com/foodtracker/api/AuthController.java', group: 'API & Domain', language: 'java', content: authController },
  { path: 'src/main/java/com/foodtracker/api/DeliveryController.java', group: 'API & Domain', language: 'java', content: deliveryController },
  { path: 'src/main/java/com/foodtracker/api/AdminSecurityController.java', group: 'API & Domain', language: 'java', content: adminSecurityController },
  { path: 'src/main/java/com/foodtracker/api/dto/ApiErrorResponse.java', group: 'API & Domain', language: 'java', content: apiErrorResponse },
  { path: 'src/main/java/com/foodtracker/api/dto/DeliveryDtos.java', group: 'API & Domain', language: 'java', content: deliveryDtos },
  { path: 'src/test/java/com/foodtracker/security/JwtTokenServiceAndConfigTest.java', group: 'Tests', language: 'java', content: jwtUnitTest },
  { path: 'src/test/java/com/foodtracker/api/DeliverySecurityIntegrationTest.java', group: 'Tests', language: 'java', content: integrationTest },
];
