FROM coturn/coturn:4.6.3

COPY turnserver.conf /etc/coturn/turnserver.conf

# TURN_SECRET is substituted at container start when set.
ENTRYPOINT ["/bin/sh", "-c"]
CMD ["sed \"s/\\${TURN_SECRET}/${TURN_SECRET}/g\" /etc/coturn/turnserver.conf > /tmp/turnserver.conf && exec turnserver -c /tmp/turnserver.conf"]
