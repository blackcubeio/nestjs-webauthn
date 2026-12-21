import { type DynamicModule, Module } from '@nestjs/common';
import { PasskeyChallenges } from './passkey-challenges';
import { Webauthn } from './webauthn';
import { WebauthnConfig } from './webauthn-config';
import type { IWebauthnAsyncOptions, IWebauthnOptions } from './webauthn.interfaces';

/**
 * THE CEREMONIES of the application: one `WebauthnConfig`, one `Webauthn` and one `PasskeyChallenges`, built at
 * start-up and global, imported once (the root module). `forRoot` when the options are known, `forRootAsync` when they
 * come from the configuration of the application.
 *
 * The challenges are kept in `CACHE_MANAGER`: the application registers `CacheModule` of `@nestjs/cache-manager`,
 * global, on a store shared by its instances (Redis). The routes, the handlers and the guard of the login are the
 * application's.
 */
@Module({})
export class WebauthnModule {
    static forRoot(options: IWebauthnOptions = {}): DynamicModule {
        return WebauthnModule.forRootAsync({
            useFactory: (): IWebauthnOptions => {
                return options;
            },
        });
    }

    static forRootAsync(options: IWebauthnAsyncOptions): DynamicModule {
        return {
            module: WebauthnModule,
            global: true,
            imports: options.imports,
            providers: [
                {
                    provide: WebauthnConfig,
                    useFactory: async (...args: unknown[]): Promise<WebauthnConfig> => {
                        return new WebauthnConfig(await options.useFactory(...args));
                    },
                    inject: options.inject,
                },
                Webauthn,
                PasskeyChallenges,
            ],
            exports: [
                WebauthnConfig,
                Webauthn,
                PasskeyChallenges,
            ],
        };
    }
}
