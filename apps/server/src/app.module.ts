import { Controller, Get, Module } from '@nestjs/common';
import { GameGateway } from './gateway/game.gateway.js';
import { RoomsService } from './rooms/rooms.service.js';

@Controller()
export class HealthController {
  @Get('health')
  health(): { status: string; service: string } {
    return { status: 'ok', service: '@cardgames/server' };
  }
}

@Module({
  controllers: [HealthController],
  providers: [RoomsService, GameGateway],
  exports: [RoomsService],
})
export class AppModule {}
