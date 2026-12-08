import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

void [ConflictException, NotFoundException]; // you will need these
import { PrismaService } from '../prisma/prisma.service.js';
import type { Booking } from '../generated/prisma/client.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<Booking[]> {
    return this.prisma.booking.findMany({ orderBy: { createdAt: 'desc' } });
  }

  // TODO C1: in ONE transaction (this.prisma.$transaction(async (tx) => { ... })):
  //  - 404 if the event does not exist
  //  - add dto.seats to event.booked ONLY IF they fit, using tx.event.updateMany with a
  //    condition in where; if no row was updated, throw ConflictException(`Only ${left} seat(s) left`)
  //  - create and return the booking
  // Read first, check in JavaScript, then update is NOT enough: see the last e2e test.
  async create(eventId: number, dto: CreateBookingDto) {
    return this.prisma.$transaction(async (tx) => {
      // 1. Check whether the event exists
      const event = await tx.event.findUnique({
        where: { id: eventId },
      });

      if (!event) {
        throw new NotFoundException('Event not found');
      }

      // 2. Atomically reserve seats only if they fit
      const result = await tx.event.updateMany({
        where: {
          id: eventId,
          booked: {
            lte: event.capacity - dto.seats,
          },
        },
        data: {
          booked: {
            increment: dto.seats,
          },
        },
      });

      // 3. Check whether the seats were successfully reserved
      if (result.count === 0) {
        const left = event.capacity - event.booked;

        throw new ConflictException(`Only ${left} seat(s) left`);
      }

      // 4. Create the booking
      return tx.booking.create({
        data: {
          name: dto.name,
          email: dto.email,
          seats: dto.seats,
          eventId: eventId,
        },
      });
    });
  }

  // TODO C2: 404 if the booking does not exist; otherwise delete it AND give its seats
  // back to the event, both in one transaction (the array form of $transaction is enough)
  async remove(id: number): Promise<void> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Find the booking
      const booking = await tx.booking.findUnique({
        where: { id },
      });

      if (!booking) {
        throw new NotFoundException('Booking not found');
      }

      // 2. Delete the booking and give its seats back to the event
      await Promise.all([
        tx.booking.delete({ where: { id } }),
        tx.event.update({
          where: { id: booking.eventId },
          data: {
            booked: {
              decrement: booking.seats,
            },
          },
        }),
      ]);
    });
  }
}
